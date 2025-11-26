import { X, Mail } from 'lucide-react';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'framer-motion';
import alImg from '../assets/al.jpg';
import weImg from '../assets/we.jpg';

interface AboutPanelProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'midnight' | 'studio' | 'light';
}

export function AboutPanel({ isOpen, onClose, theme }: AboutPanelProps) {
  const bgClass = {
    midnight: 'bg-[#1E1E1E] border-gray-800 text-gray-200',
    studio: 'bg-[#222222] border-[#444444] text-[#CCCCCC]',
    light: 'bg-white border-gray-200 text-gray-900'
  }[theme];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black z-[60]"
          />
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className={clsx(
              "fixed right-0 top-0 bottom-0 w-full max-w-md shadow-2xl z-[70] flex flex-col border-l",
              bgClass
            )}
          >
            {/* Header */}
            <div className="p-6 border-b border-white/10 flex items-center justify-between shrink-0">
              <h2 className="text-xl font-bold flex items-center gap-2">
                关于 (About)
              </h2>
              <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* Author Info */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider opacity-60">Developer</h3>
                <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 border border-white/5">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-xl">
                        IW
                    </div>
                    <div>
                        <div className="font-bold">Ike William</div>
                        <div className="flex items-center gap-2 text-sm opacity-70 mt-1">
                            <Mail size={14} />
                            <a href="mailto:ikewilliam9@outlook.com" className="hover:text-blue-400 transition-colors">
                                ikewilliam9@outlook.com
                            </a>
                        </div>
                    </div>
                </div>
              </div>

              {/* Buy Coffee Section */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider opacity-60">请作者喝杯咖啡 (Buy author a coffee)</h3>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2 text-center">
                        <div className="aspect-square rounded-xl overflow-hidden bg-white p-2 shadow-sm">
                            <img src={alImg} alt="Alipay" className="w-full h-full object-contain" />
                        </div>
                        <div className="text-sm opacity-70">Alipay</div>
                    </div>
                    <div className="space-y-2 text-center">
                        <div className="aspect-square rounded-xl overflow-hidden bg-white p-2 shadow-sm">
                            <img src={weImg} alt="WeChat Pay" className="w-full h-full object-contain" />
                        </div>
                        <div className="text-sm opacity-70">WeChat Pay</div>
                    </div>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
