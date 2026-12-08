'use client';
import {
  createBookViewer,
  imageSource,
  pdfSource
} from "../chunk-WN55BZ7T.js";

// src/react/Button.tsx
import { forwardRef } from "react";
import { jsx } from "react/jsx-runtime";
var VARIANT = {
  brand: "",
  primary: "na-pill--dark",
  secondary: "na-pill--secondary",
  ghost: "na-pill--ghost"
};
var SIZE = {
  md: "",
  sm: "na-pill--sm",
  icon: "na-pill--icon",
  "icon-sm": "na-pill--icon na-pill--sm"
};
function pillClass(variant = "primary", size = "md", extra = "") {
  return ["na-pill", VARIANT[variant], SIZE[size], extra].filter(Boolean).join(" ");
}
var Button = forwardRef(function Button2({ variant = "primary", size = "md", className = "", type = "button", ...rest }, ref) {
  return /* @__PURE__ */ jsx("button", { ref, type, className: pillClass(variant, size, className), ...rest });
});
var ButtonLink = forwardRef(function ButtonLink2({ variant = "primary", size = "md", className = "", ...rest }, ref) {
  return /* @__PURE__ */ jsx("a", { ref, className: pillClass(variant, size, className), ...rest });
});
function NavBackButton({ "aria-label": label = "Back", size = "icon", ...rest }) {
  return /* @__PURE__ */ jsx(Button, { variant: "secondary", size, "aria-label": label, ...rest, children: /* @__PURE__ */ jsx("svg", { viewBox: "0 0 20 20", width: "20", height: "20", fill: "none", stroke: "currentColor", strokeWidth: "1.67", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: /* @__PURE__ */ jsx("path", { d: "M15.833 10H4.167M10 15.833 4.167 10 10 4.167" }) }) });
}

// src/react/surfaces.tsx
import { jsx as jsx2, jsxs } from "react/jsx-runtime";
var cx = (...c) => c.filter(Boolean).join(" ");
function Card({ as, tone = "marketing", className, ...rest }) {
  const Tag2 = as ?? (rest.href ? "a" : "div");
  return /* @__PURE__ */ jsx2(
    Tag2,
    {
      className: cx("na-card", tone === "flat" && "na-card--flat", tone === "section" && "na-card--flat na-card--section", className),
      ...rest
    }
  );
}
function Badge({ variant = "neutral", className, ...rest }) {
  return /* @__PURE__ */ jsx2("span", { className: cx("na-badge", variant !== "neutral" && `na-badge--${variant}`, className), ...rest });
}
function Tag({ className, ...rest }) {
  return /* @__PURE__ */ jsx2("span", { className: cx("na-tag", className), ...rest });
}
function MetricCard({ label, value, icon, hint }) {
  return /* @__PURE__ */ jsxs(Card, { tone: "flat", className: "na-metric", children: [
    /* @__PURE__ */ jsxs("span", { className: "na-metric__label", children: [
      icon,
      label
    ] }),
    /* @__PURE__ */ jsx2("p", { className: "na-metric__value", children: value }),
    hint ? /* @__PURE__ */ jsx2("span", { className: "na-metric__hint", children: hint }) : null
  ] });
}
function SectionCard({
  title,
  action,
  className,
  bodyClassName,
  children
}) {
  return /* @__PURE__ */ jsxs(Card, { tone: "section", className: cx("na-section-card", className), children: [
    title || action ? /* @__PURE__ */ jsxs("div", { className: "na-section-card__head", children: [
      title ? /* @__PURE__ */ jsx2("h3", { className: "na-section-card__title", children: title }) : /* @__PURE__ */ jsx2("span", {}),
      action
    ] }) : null,
    /* @__PURE__ */ jsx2("div", { className: cx("na-section-card__body", bodyClassName), children })
  ] });
}
function Eyebrow({ className, ...rest }) {
  return /* @__PURE__ */ jsx2("span", { className: cx("na-eyebrow", className), ...rest });
}
function Display({ size = "lg", className, ...rest }) {
  return /* @__PURE__ */ jsx2("h1", { className: cx("na-display", size === "sm" && "na-display--sm", className), ...rest });
}
function Accent({ className, ...rest }) {
  return /* @__PURE__ */ jsx2("em", { className: cx("na-accent", className), ...rest });
}

// src/react/chrome.tsx
import { jsx as jsx3, jsxs as jsxs2 } from "react/jsx-runtime";
function Background() {
  return /* @__PURE__ */ jsxs2("div", { className: "na-bg", "aria-hidden": "true", children: [
    /* @__PURE__ */ jsx3("div", { className: "na-bg__grid" }),
    /* @__PURE__ */ jsxs2("div", { className: "na-bg__washes", children: [
      /* @__PURE__ */ jsx3("div", { className: "na-bg__wash na-bg__wash--blue-soft" }),
      /* @__PURE__ */ jsx3("div", { className: "na-bg__wash na-bg__wash--gold" }),
      /* @__PURE__ */ jsx3("div", { className: "na-bg__wash na-bg__wash--blue" }),
      /* @__PURE__ */ jsx3("div", { className: "na-bg__wash na-bg__wash--blue-soft" }),
      /* @__PURE__ */ jsx3("div", { className: "na-bg__wash na-bg__wash--blue" }),
      /* @__PURE__ */ jsx3("div", { className: "na-bg__wash na-bg__wash--blue" }),
      /* @__PURE__ */ jsx3("div", { className: "na-bg__wash na-bg__wash--gold" })
    ] }),
    /* @__PURE__ */ jsx3("div", { className: "na-bg__veil" })
  ] });
}
function Chrome({ right, title, home = "/", logoSrc = "/brand/one-line-logo.png" }) {
  const mark = /* @__PURE__ */ jsx3("img", { src: logoSrc, alt: "Nerd Apply", width: 174, height: 20 });
  return /* @__PURE__ */ jsxs2("header", { className: "na-chrome", children: [
    home ? /* @__PURE__ */ jsx3("a", { className: "na-chrome__logo", href: home, "aria-label": "Nerd Apply home", children: mark }) : /* @__PURE__ */ jsx3("span", { className: "na-chrome__logo", children: mark }),
    title ? /* @__PURE__ */ jsx3("span", { className: "na-chrome__title", children: title }) : null,
    /* @__PURE__ */ jsx3("div", { className: "na-chrome__right", children: right })
  ] });
}

// src/react/BookViewer.tsx
import { forwardRef as forwardRef2, useEffect, useImperativeHandle, useRef } from "react";
import { jsx as jsx4 } from "react/jsx-runtime";
var BookViewer = forwardRef2(function BookViewer2({ className, style, ...options }, ref) {
  const host = useRef(null);
  const viewer = useRef(null);
  const latest = useRef(options);
  latest.current = options;
  useImperativeHandle(
    ref,
    () => ({
      next: () => viewer.current?.next(),
      prev: () => viewer.current?.prev(),
      turnTo: (i) => viewer.current?.turnTo(i),
      getState: () => viewer.current?.getState() ?? {
        index: 0,
        total: 0,
        ready: false,
        atStart: true,
        atEnd: false,
        mode: "spread",
        label: "",
        error: null
      },
      destroy: () => viewer.current?.destroy()
    }),
    []
  );
  useEffect(() => {
    if (!host.current) return;
    const v = createBookViewer(host.current, {
      ...latest.current,
      onChange: (s) => latest.current.onChange?.(s),
      decorate: (page, i) => latest.current.decorate?.(page, i)
    });
    viewer.current = v;
    return () => {
      v.destroy();
      viewer.current = null;
    };
  }, [options.source, options.mode, options.firstFolio, options.backCover, options.downloadUrl, JSON.stringify(options.labels ?? null)]);
  return /* @__PURE__ */ jsx4("div", { ref: host, className, style: { height: "100%", ...style } });
});
export {
  Accent,
  Background,
  Badge,
  BookViewer,
  Button,
  ButtonLink,
  Card,
  Chrome,
  Display,
  Eyebrow,
  MetricCard,
  NavBackButton,
  SectionCard,
  Tag,
  imageSource,
  pdfSource,
  pillClass
};
//# sourceMappingURL=index.js.map