import { motion } from "framer-motion";

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = "from-violet-500 to-cyan-400",
  badge,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-3 hover:border-white/20 transition-colors"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {title}
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {value}
          </p>
        </div>
        <div
          className={`h-11 w-11 shrink-0 rounded-xl bg-gradient-to-br ${accent} p-[1px] shadow-lg`}
        >
          <div className="h-full w-full rounded-[11px] bg-[#090f20] flex items-center justify-center">
            <Icon className="h-5 w-5 text-cyan-300" />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-400 truncate">{subtitle}</span>
        {badge && (
          <span className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-white/5 border border-white/10 text-slate-200">
            {badge}
          </span>
        )}
      </div>
    </motion.div>
  );
}
