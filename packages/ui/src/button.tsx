import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<typeof BaseButton> & {
  variant?: "primary" | "secondary" | "ghost";
};

export function Button({
  variant = "primary",
  style,
  ...props
}: ButtonProps) {
  const variantStyle =
    variant === "primary"
      ? {
          background: "var(--primary)",
          color: "var(--background)",
          border: "1px solid var(--primary)",
        }
      : variant === "secondary"
        ? {
            background: "transparent",
            color: "var(--foreground)",
            border: "1px solid var(--border)",
          }
        : {
            background: "transparent",
            color: "var(--muted)",
            border: "1px solid transparent",
          };

  return (
    <BaseButton
      {...props}
      style={{
        fontFamily: "var(--font-display)",
        borderRadius: "var(--radius)",
        padding: "12px 16px",
        cursor: "pointer",
        ...variantStyle,
        ...style,
      }}
    />
  );
}
