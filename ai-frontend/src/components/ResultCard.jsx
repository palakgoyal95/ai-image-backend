import { motion } from 'framer-motion';
import { Download, Check } from 'lucide-react';
import Button from './Button';

export default function ResultCard({ result, onDownload }) {
  return (
    <motion.div
      className="card p-8 md:p-12"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <motion.div
        className="flex items-center gap-2 mb-6"
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
      >
        <Check className="w-6 h-6 text-green-500" />
        <h2 className="text-2xl md:text-3xl font-bold gradient-text">
          Background Removed!
        </h2>
      </motion.div>

      <motion.div
        className="relative group mb-8"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2 }}
      >
        <img
          src={result}
          alt="Result with background removed"
          className="w-full max-w-xs mx-auto rounded-2xl shadow-2xl aspect-square object-cover"
        />
        <motion.div
          className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-primary-500/0 to-accent-500/0 group-hover:from-primary-500/10 group-hover:to-accent-500/10 transition-all"
        />
      </motion.div>

      <motion.div
        className="flex gap-4 justify-center flex-wrap"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Button
          onClick={onDownload}
          icon={Download}
          size="lg"
          variant="accent"
        >
          Download Result
        </Button>
      </motion.div>

      <p className="text-sm text-slate-500 dark:text-slate-400 text-center mt-4">
        ✨ Pro tip: Download and use your image anywhere!
      </p>
    </motion.div>
  );
}
