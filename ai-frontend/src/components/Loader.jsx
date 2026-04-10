import { motion } from "framer-motion";

export default function Loader({ message = "Processing..." }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-2">
      <div className="relative h-16 w-16">
        <motion.div
          className="absolute inset-0 rounded-full border-4 border-white/20 border-t-[color:var(--accent)]"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute inset-2 rounded-full bg-[linear-gradient(135deg,rgba(15,118,110,0.18),rgba(245,158,11,0.22))]"
          animate={{ scale: [0.92, 1, 0.92] }}
          transition={{ duration: 1.8, repeat: Infinity }}
        />
      </div>
      <motion.p
        className="text-sm font-medium text-[color:var(--muted)]"
        animate={{ opacity: [0.55, 1, 0.55] }}
        transition={{ duration: 1.5, repeat: Infinity }}
      >
        {message}
      </motion.p>
    </div>
  );
}
