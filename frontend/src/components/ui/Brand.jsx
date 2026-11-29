import brandImage from "../../assets/hero.png";

export const Brand = ({
  compact = false,
  inverse = false,
  monochrome = false,
  showText = true,
  size,
  className = "",
}) => {
  const imageSize = size || (compact ? "h-8 w-8" : "h-10 w-10");
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <img
        className={`${imageSize} object-contain ${monochrome ? "grayscale" : ""}`}
        src={brandImage}
        alt="loveable"
      />
      {showText && (
        <span
          className={`text-lg font-extrabold ${inverse ? "text-white" : "text-zinc-900"}`}
        >
          loveable
        </span>
      )}
    </div>
  );
};
