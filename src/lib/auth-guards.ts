import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./auth";
import { db } from "./db";
import { UserRole, MembershipRole } from "@prisma/client";

// Get current session (server-side)
export async function getSession() {
  return await getServerSession(authOptions);
}

// Get current user with full details
export async function getCurrentUser() {
  const session = await getSession();
  if (!session?.user?.id) return null;

  return await db.user.findUnique({
    where: { id: session.user.id },
    include: {
      memberships: {
        include: {
          organization: true,
        },
      },
    },
  });
}

// Require authentication - redirect to login if not authenticated
export async function requireAuth() {
  const session = await getSession();
  if (!session?.user) {
    redirect("/login");
  }
  return session;
}

// Require App Admin role
export async function requireAppAdmin() {
  const session = await requireAuth();
  const user = await db.user.findUnique({
    where: { id: session.user.id },
  });

  if (user?.role !== UserRole.APP_ADMIN) {
    redirect("/dashboard");
  }

  return { session, user };
}

// Check if user has access to organization
export async function requireOrgAccess(orgSlug: string) {
  const session = await requireAuth();

  const membership = await db.membership.findFirst({
    where: {
      userId: session.user.id,
      organization: { slug: orgSlug },
    },
    include: {
      organization: true,
    },
  });

  // App admins can access any org
  const user = await db.user.findUnique({
    where: { id: session.user.id },
  });

  if (!membership && user?.role !== UserRole.APP_ADMIN) {
    redirect("/dashboard");
  }

  return {
    session,
    membership,
    organization: membership?.organization,
    isAppAdmin: user?.role === UserRole.APP_ADMIN,
  };
}

// Require org manager role
export async function requireOrgManager(orgSlug: string) {
  const { session, membership, organization, isAppAdmin } =
    await requireOrgAccess(orgSlug);

  if (!isAppAdmin && membership?.role !== MembershipRole.MANAGER) {
    redirect(`/org/${orgSlug}`);
  }

  return { session, membership, organization, isAppAdmin };
}

// Check if user has access to project
export async function requireProjectAccess(projectId: string) {
  const session = await requireAuth();

  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      organization: true,
      members: {
        where: { userId: session.user.id },
      },
    },
  });

  if (!project) {
    redirect("/dashboard");
  }

  // Check org membership
  const membership = await db.membership.findFirst({
    where: {
      userId: session.user.id,
      organizationId: project.organizationId,
    },
  });

  // App admins can access any project
  const user = await db.user.findUnique({
    where: { id: session.user.id },
  });

  const isAppAdmin = user?.role === UserRole.APP_ADMIN;
  const isOrgMember = !!membership;
  const isProjectMember = project.members.length > 0;

  if (!isAppAdmin && !isOrgMember && !isProjectMember) {
    redirect("/dashboard");
  }

  return {
    session,
    project,
    membership,
    isAppAdmin,
    isOrgManager: membership?.role === MembershipRole.MANAGER,
  };
}

// Permission check helpers (non-redirecting, for conditional UI)
export async function canManageOrg(orgSlug: string): Promise<boolean> {
  const session = await getSession();
  if (!session?.user?.id) return false;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
  });

  if (user?.role === UserRole.APP_ADMIN) return true;

  const membership = await db.membership.findFirst({
    where: {
      userId: session.user.id,
      organization: { slug: orgSlug },
      role: MembershipRole.MANAGER,
    },
  });

  return !!membership;
}

export async function canCreateProject(orgSlug: string): Promise<boolean> {
  return await canManageOrg(orgSlug);
}

export async function canInviteMembers(orgSlug: string): Promise<boolean> {
  return await canManageOrg(orgSlug);
}
