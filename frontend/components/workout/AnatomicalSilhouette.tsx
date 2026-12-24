'use client';

interface AnatomicalSilhouetteProps {
  targetMuscle?: string;
  className?: string;
}

export default function AnatomicalSilhouette({ targetMuscle = 'quads', className = '' }: AnatomicalSilhouetteProps) {
  const norm = (targetMuscle || '').toLowerCase();

  const isQuads = norm.includes('quad');
  const isHamstrings = norm.includes('hamstring');
  const isGlutes = norm.includes('glute');
  const isLats = norm.includes('lat');
  const isChest = norm.includes('chest') || norm.includes('pec');
  const isDelts = norm.includes('delt') || norm.includes('shoulder');
  const isTriceps = norm.includes('tricep');
  const isBiceps = norm.includes('bicep') || norm.includes('arm');
  const isTraps = norm.includes('trap') || norm.includes('rhomboid') || norm.includes('upper back');
  const isCalves = norm.includes('calf') || norm.includes('calve') || norm.includes('soleus') || norm.includes('gastrocnemius');
  const isAbs = norm.includes('ab') || norm.includes('core');
  const isAdductors = norm.includes('adductor');

  const highlightColor = '#2EE59D';
  const baseColor = '#242C26';
  const borderColor = '#3C4A41';
  const activeClass = 'anim-muscle-pulse';

  return (
    <div className={`flex items-center justify-around bg-surface-container-low p-3 rounded-lg border border-outline-variant ${className}`}>
      {/* Front View */}
      <div className="flex flex-col items-center gap-1">
        <span className="font-metric text-[9px] uppercase tracking-wider text-on-surface-variant">Anterior (Front)</span>
        <svg viewBox="0 0 100 200" className="w-24 h-44 drop-shadow-md">
          <circle cx="50" cy="18" r="10" fill={baseColor} stroke={borderColor} strokeWidth="1.5" />
          <rect x="47" y="28" width="6" height="6" fill={baseColor} />
          <path d="M40 34 L50 31 L60 34 L66 38 L34 38 Z" fill={isTraps ? highlightColor : baseColor} className={isTraps ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <ellipse cx="29" cy="44" rx="6" ry="9" fill={isDelts ? highlightColor : baseColor} className={isDelts ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <ellipse cx="71" cy="44" rx="6" ry="9" fill={isDelts ? highlightColor : baseColor} className={isDelts ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <path d="M36 40 Q50 42 64 40 L63 56 Q50 60 37 56 Z" fill={isChest ? highlightColor : baseColor} className={isChest ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <rect x="24" y="54" width="7" height="18" rx="3.5" fill={isBiceps ? highlightColor : baseColor} className={isBiceps ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <rect x="69" y="54" width="7" height="18" rx="3.5" fill={isBiceps ? highlightColor : baseColor} className={isBiceps ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <rect x="23" y="74" width="6" height="20" rx="3" fill={baseColor} stroke={borderColor} strokeWidth="1" />
          <rect x="71" y="74" width="6" height="20" rx="3" fill={baseColor} stroke={borderColor} strokeWidth="1" />
          <rect x="42" y="60" width="16" height="26" rx="3" fill={isAbs ? highlightColor : baseColor} className={isAbs ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <path d="M40 88 L60 88 L55 98 L45 98 Z" fill={baseColor} />
          <path d="M46 100 L50 100 L49 125 L46 125 Z" fill={isAdductors ? highlightColor : baseColor} className={isAdductors ? activeClass : undefined} />
          <path d="M50 100 L54 100 L54 125 L51 125 Z" fill={isAdductors ? highlightColor : baseColor} className={isAdductors ? activeClass : undefined} />
          <path d="M36 98 L46 98 L44 140 L37 140 Z" fill={isQuads ? highlightColor : baseColor} className={isQuads ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <path d="M54 98 L64 98 L63 140 L56 140 Z" fill={isQuads ? highlightColor : baseColor} className={isQuads ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <ellipse cx="40" cy="144" rx="3.5" ry="3.5" fill={baseColor} />
          <ellipse cx="60" cy="144" rx="3.5" ry="3.5" fill={baseColor} />
          <path d="M37 148 L44 148 L43 180 L38 180 Z" fill={isCalves ? highlightColor : baseColor} className={isCalves ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <path d="M56 148 L63 148 L62 180 L57 180 Z" fill={isCalves ? highlightColor : baseColor} className={isCalves ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <ellipse cx="40" cy="186" rx="4" ry="2" fill={baseColor} />
          <ellipse cx="60" cy="186" rx="4" ry="2" fill={baseColor} />
        </svg>
      </div>

      {/* Posterior View */}
      <div className="flex flex-col items-center gap-1">
        <span className="font-metric text-[9px] uppercase tracking-wider text-on-surface-variant">Posterior (Back)</span>
        <svg viewBox="0 0 100 200" className="w-24 h-44 drop-shadow-md">
          <circle cx="50" cy="18" r="10" fill={baseColor} stroke={borderColor} strokeWidth="1.5" />
          <rect x="47" y="28" width="6" height="6" fill={baseColor} />
          <path d="M34 36 L50 32 L66 36 L58 60 L42 60 Z" fill={isTraps ? highlightColor : baseColor} className={isTraps ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <ellipse cx="29" cy="44" rx="6" ry="8" fill={isDelts ? highlightColor : baseColor} className={isDelts ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <ellipse cx="71" cy="44" rx="6" ry="8" fill={isDelts ? highlightColor : baseColor} className={isDelts ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <path d="M40 54 L60 54 L56 86 L44 86 Z" fill={isLats ? highlightColor : baseColor} className={isLats ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <rect x="24" y="52" width="7" height="18" rx="3.5" fill={isTriceps ? highlightColor : baseColor} className={isTriceps ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <rect x="69" y="52" width="7" height="18" rx="3.5" fill={isTriceps ? highlightColor : baseColor} className={isTriceps ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <rect x="23" y="72" width="6" height="20" rx="3" fill={baseColor} stroke={borderColor} strokeWidth="1" />
          <rect x="71" y="72" width="6" height="20" rx="3" fill={baseColor} stroke={borderColor} strokeWidth="1" />
          <path d="M38 88 Q50 86 62 88 L60 106 Q50 112 40 106 Z" fill={isGlutes ? highlightColor : baseColor} className={isGlutes ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <path d="M38 108 L47 108 L45 142 L38 142 Z" fill={isHamstrings ? highlightColor : baseColor} className={isHamstrings ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <path d="M53 108 L62 108 L62 142 L55 142 Z" fill={isHamstrings ? highlightColor : baseColor} className={isHamstrings ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <ellipse cx="41" cy="145" rx="3" ry="1.5" fill={baseColor} />
          <ellipse cx="59" cy="145" rx="3" ry="1.5" fill={baseColor} />
          <path d="M36 148 Q33 162 39 178 L43 178 Q45 162 43 148 Z" fill={isCalves ? highlightColor : baseColor} className={isCalves ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <path d="M57 148 Q55 162 57 178 L61 178 Q67 162 64 148 Z" fill={isCalves ? highlightColor : baseColor} className={isCalves ? activeClass : undefined} stroke={borderColor} strokeWidth="1" />
          <ellipse cx="40" cy="184" rx="3" ry="2" fill={baseColor} />
          <ellipse cx="60" cy="184" rx="3" ry="2" fill={baseColor} />
        </svg>
      </div>
    </div>
  );
}
