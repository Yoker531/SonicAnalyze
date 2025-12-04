import React from 'react';

interface ResultCardProps {
  labelEn: string;
  labelZh: string;
  value: string | number;
  secondaryValue?: string; // For Chinese translation or extra info like scale
  color?: 'cyan' | 'purple' | 'emerald' | 'rose' | 'amber';
  icon?: React.ReactNode;
  delay?: number;
}

const ResultCard: React.FC<ResultCardProps> = ({ 
  labelEn, 
  labelZh, 
  value, 
  secondaryValue, 
  color = 'cyan', 
  icon, 
  delay = 0 
}) => {
  
  const colorClasses = {
    cyan: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/5',
    purple: 'text-purple-400 border-purple-500/30 bg-purple-500/5',
    emerald: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/5',
    rose: 'text-rose-400 border-rose-500/30 bg-rose-500/5',
    amber: 'text-amber-400 border-amber-500/30 bg-amber-500/5',
  };

  return (
    <div 
      className={`relative overflow-hidden rounded-xl border p-5 transition-all duration-700 ease-out transform translate-y-0 opacity-100 ${colorClasses[color]} flex flex-col justify-between min-h-[140px]`}
      style={{ animation: `fadeInUp 0.6s ease-out ${delay}s backwards` }}
    >
      <div className="flex justify-between items-start mb-3">
        <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-widest opacity-90 text-white">{labelEn}</span>
            <span className="text-[10px] font-medium opacity-60 text-gray-300">{labelZh}</span>
        </div>
        {icon && <div className="opacity-80 -mt-1">{icon}</div>}
      </div>
      
      <div className="flex flex-col gap-1 z-10">
        <span className="text-3xl font-bold tracking-tight text-white break-words leading-tight">{value}</span>
        {secondaryValue && <span className="text-sm opacity-70 font-medium text-white/80">{secondaryValue}</span>}
      </div>
      
      {/* Decorative gradient blob */}
      <div className={`absolute -right-6 -bottom-6 w-32 h-32 rounded-full blur-3xl opacity-20 bg-${color}-500 pointer-events-none`}></div>
    </div>
  );
};

export default ResultCard;