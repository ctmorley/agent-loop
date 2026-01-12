"use client";

import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  showText?: boolean;
  animated?: boolean;
}

export function Logo({
  className,
  size = "md",
  showText = true,
  animated = true
}: LogoProps) {
  const sizes = {
    sm: { icon: 24, text: "text-lg" },
    md: { icon: 32, text: "text-xl" },
    lg: { icon: 48, text: "text-3xl" },
    xl: { icon: 64, text: "text-4xl" },
  };

  const { icon, text } = sizes[size];

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {/* Logo Icon - Infinity loop with circuit lines */}
      <div className={cn("relative", animated && "pulse-neon")}>
        <svg
          width={icon}
          height={icon}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="relative z-10"
        >
          {/* Outer glow ring */}
          <circle
            cx="32"
            cy="32"
            r="28"
            stroke="#00fff2"
            strokeWidth="1"
            opacity="0.3"
          />

          {/* Infinity loop / Agent Loop symbol */}
          <path
            d="M16 32C16 26 20 22 26 22C32 22 32 32 32 32C32 32 32 22 38 22C44 22 48 26 48 32C48 38 44 42 38 42C32 42 32 32 32 32C32 32 32 42 26 42C20 42 16 38 16 32Z"
            stroke="url(#tealGradient)"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />

          {/* Center dot - the "agent" */}
          <circle
            cx="32"
            cy="32"
            r="3"
            fill="#00fff2"
            className={animated ? "animate-pulse" : ""}
          />

          {/* Circuit nodes */}
          <circle cx="20" cy="32" r="2" fill="#00fff2" opacity="0.7" />
          <circle cx="44" cy="32" r="2" fill="#00fff2" opacity="0.7" />
          <circle cx="32" cy="24" r="1.5" fill="#00fff2" opacity="0.5" />
          <circle cx="32" cy="40" r="1.5" fill="#00fff2" opacity="0.5" />

          {/* Circuit lines */}
          <path
            d="M8 32H14M50 32H56M32 8V14M32 50V56"
            stroke="#00fff2"
            strokeWidth="1"
            opacity="0.3"
            strokeLinecap="round"
          />

          {/* Corner accents */}
          <path
            d="M12 12L18 18M46 18L52 12M12 52L18 46M46 46L52 52"
            stroke="#00fff2"
            strokeWidth="1"
            opacity="0.2"
            strokeLinecap="round"
          />

          {/* Gradients */}
          <defs>
            <linearGradient id="tealGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00fff2" />
              <stop offset="50%" stopColor="#00ccc2" />
              <stop offset="100%" stopColor="#00fff2" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Logo Text */}
      {showText && (
        <span className={cn(
          "font-bold tracking-tight text-[#00fff2]",
          text
        )}>
          Agent<span className="text-white">Loop</span>
        </span>
      )}
    </div>
  );
}

// Compact version for favicon/small spaces
export function LogoIcon({
  size = 32,
  className
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("neon-glow", className)}
    >
      <circle
        cx="32"
        cy="32"
        r="28"
        stroke="#00fff2"
        strokeWidth="2"
        fill="rgba(0,0,0,0.8)"
      />
      <path
        d="M16 32C16 26 20 22 26 22C32 22 32 32 32 32C32 32 32 22 38 22C44 22 48 26 48 32C48 38 44 42 38 42C32 42 32 32 32 32C32 32 32 42 26 42C20 42 16 38 16 32Z"
        stroke="#00fff2"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="32" cy="32" r="4" fill="#00fff2" />
    </svg>
  );
}
