import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface MenuItem {
  key: string;
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  hint?: string; // shown after the label, e.g. why an item is disabled
  danger?: boolean;
}

/**
 * Three-dot menu button for a table row, following the WAI-ARIA menu button pattern.
 *
 * - The button's accessible name names its row ("Actions for app-01").
 * - Enter, Space or ArrowDown open the menu on the first item; ArrowUp opens it on the last.
 * - In the menu: ArrowDown/ArrowUp move (wrapping), Home/End jump, Enter/Space choose,
 *   Escape closes and returns focus to the button, Tab closes and lets focus move on.
 * - Disabled items stay focusable (aria-disabled) so screen readers can still read why.
 * The menu is rendered in a portal with fixed position, so the table's rounded corners do not clip it.
 */
export function RowMenu({ rowName, items }: { rowName: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const menuId = useId();

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  }, []);

  const openAt = (index: number) => {
    setActive(index);
    setOpen(true);
  };

  // Place the menu under the button (or above it when there is no room), right-aligned with it.
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const place = () => {
      const r = button.current!.getBoundingClientRect();
      const height = menu.current?.offsetHeight ?? 0;
      const up = r.bottom + height + 8 > window.innerHeight && r.top > height + 8;
      setPos({ top: up ? r.top - height - 4 : r.bottom + 4, left: r.right, up });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  // Move focus to the active item whenever it changes.
  useEffect(() => {
    if (open) itemRefs.current[active]?.focus();
  }, [open, active, pos]);

  // Close on a click outside the button and the menu.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t)) close(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, close]);

  const choose = (item: MenuItem) => {
    if (item.disabled) return;
    close(true);
    item.onSelect?.();
  };

  const onButtonKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openAt(0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openAt(items.length - 1);
    }
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    const last = items.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => (i >= last ? 0 : i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => (i <= 0 ? last : i - 1));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(items[active]);
        break;
      case "Escape":
        e.preventDefault();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className="row-menu-btn"
        aria-label={`Actions for ${rowName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : openAt(0))}
        onKeyDown={onButtonKey}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open &&
        createPortal(
          <ul
            ref={menu}
            id={menuId}
            role="menu"
            aria-label={`Actions for ${rowName}`}
            className={`row-menu${pos?.up ? " up" : ""}`}
            style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden" }}
            onKeyDown={onMenuKey}
          >
            {items.map((item, i) => (
              <li
                key={item.key}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                role="menuitem"
                tabIndex={i === active ? 0 : -1}
                aria-disabled={item.disabled || undefined}
                className={`row-menu-item${item.danger ? " danger" : ""}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(item)}
              >
                <span>{item.label}</span>
                {item.hint && <span className="row-menu-hint">{item.hint}</span>}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
