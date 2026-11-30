import { motion } from "motion/react";
import { ArchLogo } from "@/components/ui/Brand";

export const LoadingScreen = ({
  label = "Restoring your workspace",
  sublabel = "",
}) => {
  return (
    <main className="grid min-h-svh w-screen place-items-center bg-[#111116] text-white select-none">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="flex flex-col items-center gap-6 px-6"
      >
        {/* Crisp Arch Logo */}
        <div className="flex items-center justify-center">
          <ArchLogo className="size-11 text-zinc-100 transition-opacity hover:opacity-100 opacity-90" />
        </div>

        {/* Brand Name */}
        <div className="flex items-center gap-1.5 -mt-2">
          <span className="text-[17px] font-semibold tracking-tight text-zinc-100">
            Auren
          </span>
        </div>

        {/* Minimal Linear Progress Line */}
        <div className="h-[2px] w-36 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="h-full w-14 rounded-full bg-zinc-300"
            animate={{ x: ["-100%", "260%"] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>

        {/* Status Message */}
        <div className="flex flex-col items-center gap-1 text-center -mt-2">
          <span className="text-[12px] font-normal text-zinc-400">
            {label}
          </span>
          {sublabel && (
            <span className="max-w-xs text-[11px] font-normal text-zinc-500">
              {sublabel}
            </span>
          )}
        </div>
      </motion.div>
    </main>
  );
};

export default LoadingScreen;
