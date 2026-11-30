export function ArchLogo({ className = "size-6", fill = "currentColor" }) {
  return (
    <svg
      viewBox="0 0 68 68"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M18 52C22.5 39 27.5 22 34 16C40.5 22 45.5 39 50 52C43.5 47 38.5 44 34 44C29.5 44 24.5 47 18 52Z"
        fill={fill}
      />
    </svg>
  );
}

export const Brand = ({
  compact = false,
  inverse = false,
  monochrome = false,
  showText = true,
  size,
  className = "",
}) => {
  const logoSize = size || (compact ? "size-6" : "size-8");
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <ArchLogo
        className={`${logoSize} shrink-0 text-white ${monochrome ? "grayscale" : ""}`}
      />
      {showText && (
        <span
          className={`text-lg font-extrabold ${inverse ? "text-white" : "text-white"}`}
        >
          Auren
        </span>
      )}
    </div>
  );
};
