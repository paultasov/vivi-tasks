const icons = {
  analytics: new URL("../assets/icons/analytics.svg", import.meta.url).href,
  messenger: new URL("../assets/icons/messenger.svg", import.meta.url).href,
  gallery: new URL("../assets/icons/gallery.svg", import.meta.url).href,
  operations: new URL("../assets/icons/operations.svg", import.meta.url).href,
  consultations: new URL("../assets/icons/consultations.svg", import.meta.url)
    .href,
  calendar: new URL("../assets/icons/calendar.svg", import.meta.url).href,
  tasks: new URL("../assets/icons/tasks.svg", import.meta.url).href,
};
export type KitNavigationName = keyof typeof icons;
export function KitNavigationIcon({ name }: { name: KitNavigationName }) {
  return (
    <img
      className="kit-navigation-icon"
      src={icons[name]}
      width="32"
      height="32"
      alt=""
      aria-hidden="true"
    />
  );
}
