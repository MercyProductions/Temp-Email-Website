import { useEffect } from 'react';
import { Mail, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

const tones = {
  mail:    { icon: Mail,         ring: 'border-violet-500/50',  glow: 'shadow-violet-500/30',  text: 'text-violet-300' },
  success: { icon: CheckCircle2, ring: 'border-emerald-500/40', glow: 'shadow-emerald-500/15', text: 'text-emerald-300' },
  error:   { icon: AlertTriangle,ring: 'border-red-500/40',     glow: 'shadow-red-500/15',     text: 'text-red-300' },
  info:    { icon: Info,         ring: 'border-edge',           glow: 'shadow-black/30',       text: 'text-zinc-300' },
};

/** Bottom-right notification; auto-dismisses. New-mail events use tone="mail". */
export default function Toast({ text, tone = 'info', onDone }) {
  const { icon: Icon, ring, glow, text: textCls } = tones[tone] ?? tones.info;

  useEffect(() => {
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div className={`fixed bottom-5 right-5 z-50 animate-pop max-w-sm rounded-xl border ${ring} bg-panel/95 backdrop-blur px-4 py-3 shadow-2xl ${glow} flex items-center gap-3`}>
      <Icon className={`size-4 shrink-0 ${textCls}`} />
      <p className="text-[13px] text-zinc-200 leading-snug">{text}</p>
    </div>
  );
}
