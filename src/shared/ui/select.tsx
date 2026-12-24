import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import "./select.css";

export interface SelectOption {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
}
interface Props {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  disabled?: boolean;
}
const allValue = "__vivi_all__";
const encode = (value: string) => (value === "" ? allValue : value);

export function Select({
  label,
  value,
  onValueChange,
  options,
  disabled,
}: Props) {
  const selected = options.find((option) => option.value === value);
  const groups = [
    ...new Set(
      options.flatMap((option) => (option.group ? [option.group] : [])),
    ),
  ];
  const item = (option: SelectOption) => (
    <SelectPrimitive.Item
      key={option.value}
      value={encode(option.value)}
      disabled={option.disabled}
      textValue={option.label}
      data-value={option.value}
      className="select-option"
    >
      <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="select-indicator">
        <Check size={16} />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
  return (
    <SelectPrimitive.Root
      value={encode(value)}
      onValueChange={(next) => onValueChange(next === allValue ? "" : next)}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        className="select-trigger"
        aria-label={label}
        data-value={value}
        title={selected?.label}
      >
        <SelectPrimitive.Value>
          {selected?.label ?? "Выбрать"}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="select-chevron" size={16} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="select-content"
          aria-label={label}
        >
          <SelectPrimitive.ScrollUpButton className="select-scroll">
            <ChevronUp size={16} />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="select-viewport">
            {options.filter((option) => !option.group).map(item)}
            {groups.map((group) => (
              <SelectPrimitive.Group key={group}>
                <SelectPrimitive.Label className="select-group-label">
                  {group}
                </SelectPrimitive.Label>
                {options.filter((option) => option.group === group).map(item)}
              </SelectPrimitive.Group>
            ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="select-scroll">
            <ChevronDown size={16} />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
