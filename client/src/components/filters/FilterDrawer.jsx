import Drawer from "../common/Drawer";
import Button from "../common/Button";
import FilterSidebar from "./FilterSidebar";
import { useFiltersStore } from "../../store/useFiltersStore";
import { useUiStore } from "../../store/useUiStore";

export default function FilterDrawer({ variant = "residential" }) {
  const open = useUiStore((s) => s.filterDrawerOpen);
  const close = useUiStore((s) => s.closeFilterDrawer);
  const { reset, activeCount } = useFiltersStore();
  return (
    <Drawer
      open={open}
      onClose={close}
      side="right"
      title="Filters"
      footer={
        <div className="flex items-center justify-between">
          <button onClick={reset} className="text-sm text-danger">Reset all</button>
          <Button onClick={close}>
            Show results{activeCount() > 0 ? ` (${activeCount()})` : ""}
          </Button>
        </div>
      }
    >
      {/* The drawer supplies its own title and padding, so the panel drops its
          card chrome and header band here. */}
      <FilterSidebar variant={variant} className="!border-0 !shadow-none !rounded-none" hideHeader />
    </Drawer>
  );
}
