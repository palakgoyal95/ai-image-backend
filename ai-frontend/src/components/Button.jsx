import clsx from "classnames";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";

const variantClasses = {
  primary: "button-primary",
  secondary: "button-secondary",
  accent: "button-accent",
  ghost: "button-ghost",
};

const sizeClasses = {
  sm: "button-sm",
  md: "button-md",
  lg: "button-lg",
};

export default function Button({
  children,
  onClick,
  disabled = false,
  loading = false,
  icon: Icon,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
}) {
  const isDisabled = disabled || loading;

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      aria-busy={loading}
      className={clsx(
        "button-shell",
        sizeClasses[size],
        variantClasses[variant],
        className
      )}
      whileHover={isDisabled ? { y: 0, scale: 1 } : { y: -2, scale: 1.01 }}
      whileTap={isDisabled ? { scale: 1 } : { scale: 0.985 }}
    >
      <span className="button-content">
        {loading ? (
          <span className="button-icon-shell">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
        ) : Icon ? (
          <span className="button-icon-shell">
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
        <span className="button-label">{loading ? "Working..." : children}</span>
      </span>
    </motion.button>
  );
}
