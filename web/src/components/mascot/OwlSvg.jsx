// Cú mèo đội mũ cử nhân, vẽ bằng SVG để phóng to vẫn nét và đổi màu bằng biến CSS.
// Phần chuyển động (mắt, cánh, mũ) do CSS và Mascot.jsx điều khiển qua class.
// pupilOffset: { x, y } tính theo đơn vị viewBox, tối đa ~4.
export default function OwlSvg({ pupilOffset = { x: 0, y: 0 }, className = '' }) {
  const pupil = `translate(${pupilOffset.x.toFixed(2)} ${pupilOffset.y.toFixed(2)})`;
  return (
    <svg className={`owl ${className}`} viewBox="0 0 120 124" aria-hidden="true" focusable="false">
      <ellipse className="owl__shadow" cx="60" cy="118" rx="30" ry="4.5" />

      <g className="owl__body">
        {/* Cánh vẽ trước thân để mép trong bị thân che */}
        <path className="owl__wing owl__wing--left" d="M33 66 C18 72 16 96 30 106 C36 98 40 84 38 68 Z" />
        <path className="owl__wing owl__wing--right" d="M87 66 C102 72 104 96 90 106 C84 98 80 84 82 68 Z" />

        <ellipse className="owl__torso" cx="60" cy="78" rx="32" ry="34" />
        <ellipse className="owl__belly" cx="60" cy="90" rx="19" ry="18" />
        <path className="owl__feather" d="M52 86 q4 4 8 0 q4 4 8 0" />
        <path className="owl__feather" d="M54 95 q3 3 6 0 q3 3 6 0" />

        <ellipse className="owl__foot" cx="50" cy="111" rx="6" ry="3" />
        <ellipse className="owl__foot" cx="70" cy="111" rx="6" ry="3" />

        {/* Mặt */}
        <ellipse className="owl__disc" cx="60" cy="62" rx="27" ry="18" />
        <g className="owl__eye owl__eye--left">
          <circle className="owl__eye-white" cx="47" cy="62" r="11" />
          <g transform={pupil}>
            <circle className="owl__pupil" cx="47" cy="62" r="5.5" />
            <circle className="owl__glint" cx="49" cy="60" r="1.8" />
          </g>
          <ellipse className="owl__lid" cx="47" cy="62" rx="12" ry="12" />
        </g>
        <g className="owl__eye owl__eye--right">
          <circle className="owl__eye-white" cx="73" cy="62" r="11" />
          <g transform={pupil}>
            <circle className="owl__pupil" cx="73" cy="62" r="5.5" />
            <circle className="owl__glint" cx="75" cy="60" r="1.8" />
          </g>
          <ellipse className="owl__lid" cx="73" cy="62" rx="12" ry="12" />
        </g>
        <path className="owl__beak" d="M56 70 L64 70 L60 77 Z" />

        {/* Mũ cử nhân */}
        <g className="owl__cap">
          <path className="owl__cap-base" d="M42 40 L42 49 C50 53 70 53 78 49 L78 40 Z" />
          <path className="owl__cap-top" d="M60 25 L97 36 L60 47 L23 36 Z" />
          <circle className="owl__cap-button" cx="60" cy="36" r="2" />
          <path className="owl__tassel-cord" d="M60 36 L88 40 L88 54" />
          <path className="owl__tassel" d="M85 53 L91 53 L92 61 L84 61 Z" />
        </g>
      </g>
    </svg>
  );
}
