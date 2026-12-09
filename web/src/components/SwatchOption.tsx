// Figma 'SwatchOption'(15:332): 스와치 · 이름 · 선택 원
export function SwatchOption({
  swatch,
  label,
  selected,
  onSelect,
}: {
  swatch: string;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`swatch-option glass${selected ? " swatch-option--on" : ""}`}
      onClick={onSelect}
    >
      <img src={swatch} alt="" className="swatch-option__swatch" />
      <span className="grow t-small-m">{label}</span>
      <span className="swatch-option__check" aria-hidden />
    </button>
  );
}
