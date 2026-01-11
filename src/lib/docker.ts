import type Docker from "dockerode";
import { Readable, Writable } from "stream";

// Lazy load Docker client to avoid SSR issues with ssh2
let dockerInstance: Docker | null = null;

async function getDocker(): Promise<Docker> {
  if (!dockerInstance) {
    const Dockerode = (await import("dockerode")).default;
    dockerInstance = new Dockerode({
      socketPath: process.env.DOCKER_SOCKET || "/var/run/docker.sock",
    });
  }
  return dockerInstance;
}

export interface ContainerConfig {
  name: string;
  image: string;
  workDir: string;
  hostPath?: string;
  env?: Record<string, string>;
  ports?: { container: number; host: number }[];
}

export interface ContainerInfo {
  id: string;
  name: string;
  status: "running" | "stopped" | "creating" | "error";
  image: string;
  created: Date;
}

export interface ExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

// Container templates for different project types
export const CONTAINER_TEMPLATES: Record<string, Partial<ContainerConfig>> = {
  nodejs: {
    image: "node:20-alpine",
    workDir: "/app",
    env: { NODE_ENV: "development" },
  },
  python: {
    image: "python:3.12-slim",
    workDir: "/app",
    env: { PYTHONUNBUFFERED: "1" },
  },
  go: {
    image: "golang:1.22-alpine",
    workDir: "/app",
    env: { CGO_ENABLED: "0" },
  },
  rust: {
    image: "rust:1.75-slim",
    workDir: "/app",
  },
  ruby: {
    image: "ruby:3.3-slim",
    workDir: "/app",
  },
  java: {
    image: "eclipse-temurin:21-jdk",
    workDir: "/app",
  },
  generic: {
    image: "alpine:latest",
    workDir: "/app",
  },
};

/**
 * Check if Docker is available
 */
export async function isDockerAvailable(): Promise<boolean> {
  try {
    const docker = await getDocker();
    await docker.ping();
    return true;
  } catch {
    return false;
  }
}

/**
 * Get or create a container for a project
 */
export async function getOrCreateContainer(
  config: ContainerConfig
): Promise<string> {
  const docker = await getDocker();
  const containerName = `agentloops-${config.name}`;

  try {
    const container = docker.getContainer(containerName);
    const info = await container.inspect();

    if (!info.State.Running) {
      await container.start();
    }

    return container.id;
  } catch {
    return await createContainer(config);
  }
}

/**
 * Create a new container
 */
export async function createContainer(config: ContainerConfig): Promise<string> {
  const docker = await getDocker();
  const containerName = `agentloops-${config.name}`;

  const binds: string[] = [];
  if (config.hostPath) {
    binds.push(`${config.hostPath}:${config.workDir}`);
  }

  const exposedPorts: Record<string, object> = {};
  const portBindings: Record<string, { HostPort: string }[]> = {};

  if (config.ports) {
    for (const port of config.ports) {
      const containerPort = `${port.container}/tcp`;
      exposedPorts[containerPort] = {};
      portBindings[containerPort] = [{ HostPort: String(port.host) }];
    }
  }

  const env: string[] = [];
  if (config.env) {
    for (const [key, value] of Object.entries(config.env)) {
      env.push(`${key}=${value}`);
    }
  }

  try {
    await docker.getImage(config.image).inspect();
  } catch {
    console.log(`Pulling image: ${config.image}`);
    await pullImage(config.image);
  }

  const container = await docker.createContainer({
    name: containerName,
    Image: config.image,
    WorkingDir: config.workDir,
    Env: env,
    ExposedPorts: exposedPorts,
    Tty: true,
    OpenStdin: true,
    HostConfig: {
      Binds: binds,
      PortBindings: portBindings,
      RestartPolicy: { Name: "unless-stopped" },
    },
    Cmd: ["/bin/sh"],
  });

  await container.start();
  return container.id;
}

/**
 * Pull a Docker image
 */
async function pullImage(imageName: string): Promise<void> {
  const docker = await getDocker();
  return new Promise((resolve, reject) => {
    docker.pull(imageName, (err: Error | null, stream: NodeJS.ReadableStream) => {
      if (err) {
        reject(err);
        return;
      }

      docker.modem.followProgress(stream, (progressErr: Error | null) => {
        if (progressErr) {
          reject(progressErr);
        } else {
          resolve();
        }
      });
    });
  });
}

/**
 * Execute a command in a container
 */
export async function execInContainer(
  containerId: string,
  command: string[],
  workDir?: string
): Promise<ExecResult> {
  const docker = await getDocker();
  const container = docker.getContainer(containerId);

  const exec = await container.exec({
    Cmd: command,
    WorkingDir: workDir,
    AttachStdout: true,
    AttachStderr: true,
  });

  return new Promise((resolve, reject) => {
    exec.start({ hijack: true, stdin: false }, (err, stream) => {
      if (err) {
        reject(err);
        return;
      }

      if (!stream) {
        reject(new Error("No stream returned"));
        return;
      }

      let stdout = "";
      let stderr = "";

      const stdoutStream = new Writable({
        write(chunk, _encoding, callback) {
          stdout += chunk.toString();
          callback();
        },
      });

      const stderrStream = new Writable({
        write(chunk, _encoding, callback) {
          stderr += chunk.toString();
          callback();
        },
      });

      docker.modem.demuxStream(stream, stdoutStream, stderrStream);

      stream.on("end", async () => {
        try {
          const inspectData = await exec.inspect();
          resolve({
            exitCode: inspectData.ExitCode ?? 0,
            stdout: stdout.trim(),
            stderr: stderr.trim(),
          });
        } catch (inspectErr) {
          reject(inspectErr);
        }
      });

      stream.on("error", reject);
    });
  });
}

/**
 * Execute a command with streaming output
 */
export async function* execStreamInContainer(
  containerId: string,
  command: string[],
  workDir?: string
): AsyncGenerator<{ type: "stdout" | "stderr" | "exit"; data: string | number }> {
  const docker = await getDocker();
  const container = docker.getContainer(containerId);

  const exec = await container.exec({
    Cmd: command,
    WorkingDir: workDir,
    AttachStdout: true,
    AttachStderr: true,
    Tty: false,
  });

  const stream = await exec.start({ hijack: true, stdin: false });

  const chunks: { type: "stdout" | "stderr"; data: string }[] = [];
  let resolveNext: (() => void) | null = null;
  let streamEnded = false;

  const stdoutStream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push({ type: "stdout", data: chunk.toString() });
      if (resolveNext) {
        resolveNext();
        resolveNext = null;
      }
      callback();
    },
  });

  const stderrStream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push({ type: "stderr", data: chunk.toString() });
      if (resolveNext) {
        resolveNext();
        resolveNext = null;
      }
      callback();
    },
  });

  docker.modem.demuxStream(stream, stdoutStream, stderrStream);

  stream.on("end", () => {
    streamEnded = true;
    if (resolveNext) {
      resolveNext();
      resolveNext = null;
    }
  });

  while (!streamEnded || chunks.length > 0) {
    if (chunks.length > 0) {
      const chunk = chunks.shift()!;
      yield chunk;
    } else if (!streamEnded) {
      await new Promise<void>((resolve) => {
        resolveNext = resolve;
      });
    }
  }

  const inspectData = await exec.inspect();
  yield { type: "exit", data: inspectData.ExitCode ?? 0 };
}

/**
 * Stop a container
 */
export async function stopContainer(containerId: string): Promise<void> {
  const docker = await getDocker();
  const container = docker.getContainer(containerId);
  await container.stop();
}

/**
 * Remove a container
 */
export async function removeContainer(containerId: string): Promise<void> {
  const docker = await getDocker();
  const container = docker.getContainer(containerId);
  await container.remove({ force: true });
}

/**
 * Get container status
 */
export async function getContainerStatus(
  containerId: string
): Promise<ContainerInfo | null> {
  try {
    const docker = await getDocker();
    const container = docker.getContainer(containerId);
    const info = await container.inspect();

    return {
      id: info.Id,
      name: info.Name.replace(/^\//, ""),
      status: info.State.Running
        ? "running"
        : info.State.Paused
        ? "stopped"
        : "stopped",
      image: info.Config.Image,
      created: new Date(info.Created),
    };
  } catch {
    return null;
  }
}

/**
 * List all Agent Loop containers
 */
export async function listContainers(): Promise<ContainerInfo[]> {
  const docker = await getDocker();
  const containers = await docker.listContainers({
    all: true,
    filters: { name: ["agentloops-"] },
  });

  return containers.map((c) => ({
    id: c.Id,
    name: c.Names[0]?.replace(/^\//, "") || "",
    status: c.State === "running" ? "running" : "stopped",
    image: c.Image,
    created: new Date(c.Created * 1000),
  }));
}

/**
 * Copy file to container
 */
export async function copyToContainer(
  containerId: string,
  hostPath: string,
  containerPath: string
): Promise<void> {
  const docker = await getDocker();
  const container = docker.getContainer(containerId);
  const { promises: fs } = await import("fs");
  const tar = await import("tar-stream");

  const content = await fs.readFile(hostPath);
  const fileName = hostPath.split("/").pop() || "file";

  const pack = tar.pack();
  pack.entry({ name: fileName }, content);
  pack.finalize();

  await container.putArchive(pack as unknown as Readable, {
    path: containerPath,
  });
}

/**
 * Copy file from container
 */
export async function copyFromContainer(
  containerId: string,
  containerPath: string
): Promise<Buffer> {
  const docker = await getDocker();
  const container = docker.getContainer(containerId);
  const stream = await container.getArchive({ path: containerPath });

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

/**
 * Get container logs
 */
export async function getContainerLogs(
  containerId: string,
  tail: number = 100
): Promise<string> {
  const docker = await getDocker();
  const container = docker.getContainer(containerId);
  const logs = await container.logs({
    stdout: true,
    stderr: true,
    tail,
  });

  return logs.toString();
}

/**
 * Attach to container for interactive shell
 */
export async function attachToContainer(
  containerId: string,
  onData: (data: string) => void,
  onClose: () => void
): Promise<{
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  close: () => void;
}> {
  const docker = await getDocker();
  const container = docker.getContainer(containerId);

  const exec = await container.exec({
    Cmd: ["/bin/sh"],
    AttachStdin: true,
    AttachStdout: true,
    AttachStderr: true,
    Tty: true,
  });

  const stream = await exec.start({
    hijack: true,
    stdin: true,
    Tty: true,
  });

  stream.on("data", (chunk: Buffer) => {
    onData(chunk.toString());
  });

  stream.on("end", onClose);
  stream.on("close", onClose);

  return {
    write: (data: string) => {
      stream.write(data);
    },
    resize: async (cols: number, rows: number) => {
      await exec.resize({ w: cols, h: rows });
    },
    close: () => {
      stream.end();
    },
  };
}
