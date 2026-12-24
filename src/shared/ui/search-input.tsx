import { useId } from "react";
import { Search, X } from "lucide-react";
export function SearchInput({
  value,
  onChange,
  label = "Поиск по имени или ID",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const inputId = useId();
  return (
    <div className="search-input">
      <Search size={17} aria-hidden="true" />
      <input
        id={inputId}
        name={inputId}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          aria-label="Очистить поиск"
          onClick={() => onChange("")}
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
