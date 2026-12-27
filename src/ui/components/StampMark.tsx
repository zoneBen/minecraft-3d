import { TONE_HEX, type StampDef } from '../../core/stamps';

interface StampMarkProps {
  def: StampDef;
  size?: number;
  unlocked?: boolean;
  className?: string;
}

const shapeOuter = (shape: StampDef['shape']): string => {
  switch (shape) {
    case 'oval':
      return 'M50 5 C72 5 89 25 89 50 C89 75 72 95 50 95 C28 95 11 75 11 50 C11 25 28 5 50 5 Z';
    case 'rect':
      return 'M14 8 H86 Q92 8 92 14 V86 Q92 92 86 92 H14 Q8 92 8 86 V14 Q8 8 14 8 Z';
    case 'hex':
      return 'M50 4 L90 26 L90 74 L50 96 L10 74 L10 26 Z';
    default:
      return 'M50 5 A45 45 0 1 1 49.99 5 Z';
  }
};

const shapeInner = (shape: StampDef['shape']): string => {
  switch (shape) {
    case 'oval':
      return 'M50 11 C68 11 82 28 82 50 C82 72 68 89 50 89 C32 89 18 72 18 50 C18 28 32 11 50 11 Z';
    case 'rect':
      return 'M16 14 H84 Q86 14 86 16 V84 Q86 86 84 86 H16 Q14 86 14 84 V16 Q14 14 16 14 Z';
    case 'hex':
      return 'M50 10 L85 29 L85 71 L50 90 L15 71 L15 29 Z';
    default:
      return 'M50 11 A39 39 0 1 1 49.99 11 Z';
  }
};

/** 程序化绘制的邮戳：外框形状 × 大字符 × 上下小字，全部 SVG，无外部图片。 */
export function StampMark({ def, size = 84, unlocked = true, className }: StampMarkProps): React.JSX.Element {
  const color = unlocked ? TONE_HEX[def.tone] : '#b6ab96';
  const silhouette = !unlocked;
  const char = silhouette ? '？' : def.char;
  const topText = silhouette ? '未得' : def.place.slice(0, 4);
  const bottomText = silhouette ? '待盖' : def.kind === 'fullday' ? '满日邮戳' : '风禾邮局';
  const isGold = def.tone === 'gold';
  const kai = 'var(--font-kai)';

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={silhouette ? '尚未获得的邮戳' : def.title}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {/* 外框 */}
      <path
        d={shapeOuter(def.shape)}
        fill={unlocked ? `${color}14` : 'rgba(120,105,85,0.05)'}
        stroke={color}
        strokeWidth={3.2}
        strokeDasharray={silhouette ? '4 3' : undefined}
        strokeLinejoin="round"
      />
      <path
        d={shapeInner(def.shape)}
        fill="none"
        stroke={color}
        strokeWidth={1.1}
        strokeDasharray={silhouette ? '2 3' : def.shape === 'rect' || def.shape === 'hex' ? '1 2.2' : undefined}
        opacity={0.85}
      />
      {/* 角落小装饰 */}
      {unlocked && isGold ? (
        <g fill={color} opacity={0.9}>
          <circle cx="50" cy="13" r="1.7" />
          <circle cx="50" cy="87" r="1.7" />
          <circle cx="17" cy="50" r="1.4" />
          <circle cx="83" cy="50" r="1.4" />
        </g>
      ) : null}
      {/* 上弧字 */}
      <text
        x="50"
        y={def.shape === 'oval' ? 24 : 23}
        textAnchor="middle"
        fontSize="9.5"
        letterSpacing="1.6"
        fill={color}
        style={{ fontFamily: kai, fontWeight: 700 }}
      >
        {topText}
      </text>
      <line x1="28" y1={def.shape === 'oval' ? 28 : 27} x2="72" y2={def.shape === 'oval' ? 28 : 27} stroke={color} strokeWidth="0.8" opacity="0.7" />
      {/* 中央大字 */}
      <text
        x="50"
        y="59"
        textAnchor="middle"
        fontSize={def.char.length > 1 ? 26 : 34}
        fill={color}
        style={{ fontFamily: kai, fontWeight: 700 }}
        opacity={silhouette ? 0.6 : 0.95}
      >
        {char}
      </text>
      {/* 下弧字 */}
      <line x1="28" y1="70" x2="72" y2="70" stroke={color} strokeWidth="0.8" opacity="0.7" />
      <text
        x="50"
        y="80"
        textAnchor="middle"
        fontSize="7.5"
        letterSpacing="0.8"
        fill={color}
        style={{ fontFamily: kai, fontWeight: 600 }}
        opacity="0.92"
      >
        {bottomText}
      </text>
    </svg>
  );
}
