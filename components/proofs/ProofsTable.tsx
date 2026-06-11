"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { buildChecks, type CheckOutcome } from "./run-checks";
import { fmtPercent, fmtValue } from "./format";

type RowState =
  | { status: "pending" }
  | { status: "running" }
  | { status: "done"; outcome: CheckOutcome }
  | { status: "error"; message: string };

const CHECKS = buildChecks();

const palette = {
  text: "#e8e4da",
  muted: "#8a8578",
  faint: "#5c574c",
  amber: "#b08d4f",
  pass: "#9cb07f",
  fail: "#c0584f",
  rule: "#1c1a16",
};

const mono: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, 'Cascadia Mono', monospace",
  fontSize: "0.85rem",
};

const cell: CSSProperties = {
  padding: "0.7rem 0.9rem",
  textAlign: "right",
  verticalAlign: "top",
  whiteSpace: "nowrap",
};

function StatusMark({ state }: { state: RowState }) {
  switch (state.status) {
    case "pending":
      return <span style={{ color: palette.faint }}>·</span>;
    case "running":
      return <span style={{ color: palette.amber }}>…</span>;
    case "error":
      return <span style={{ color: palette.fail }}>!</span>;
    case "done":
      return state.outcome.pass ? (
        <span style={{ color: palette.pass }}>✓</span>
      ) : (
        <span style={{ color: palette.fail }}>✕</span>
      );
  }
}

export function ProofsTable() {
  const [rows, setRows] = useState<Record<string, RowState>>(() => {
    const initial: Record<string, RowState> = {};
    for (const def of CHECKS) initial[def.id] = { status: "pending" };
    return initial;
  });

  useEffect(() => {
    let cancelled = false;
    const setRow = (id: string, state: RowState) => {
      if (!cancelled) setRows((prev) => ({ ...prev, [id]: state }));
    };
    (async () => {
      for (const def of CHECKS) {
        if (cancelled) return;
        setRow(def.id, { status: "running" });
        // A short yield lets the "running" state paint before a heavy trace starts.
        await new Promise((resolve) => setTimeout(resolve, 30));
        try {
          const outcome = await def.run();
          setRow(def.id, { status: "done", outcome });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          setRow(def.id, { status: "error", message });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div style={{ overflowX: "auto" }}>
      <table
        style={{
          borderCollapse: "collapse",
          width: "100%",
          minWidth: "720px",
        }}
      >
        <thead>
          <tr>
            {["Quantity", "Analytic", "Computed", "Error", "Tolerance", ""].map(
              (label, i) => (
                <th
                  key={label === "" ? `blank-${i}` : label}
                  style={{
                    ...cell,
                    textAlign: i === 0 ? "left" : "right",
                    color: palette.muted,
                    fontWeight: 300,
                    fontSize: "0.7rem",
                    letterSpacing: "0.18em",
                    textTransform: "uppercase",
                    borderBottom: `1px solid ${palette.rule}`,
                  }}
                >
                  {label}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {CHECKS.map((def) => {
            const state = rows[def.id] ?? { status: "pending" as const };
            const done = state.status === "done" ? state.outcome : null;
            return (
              <FragmentRow
                key={def.id}
                quantity={def.quantity}
                analyticLabel={def.analyticLabel}
                unit={def.unit}
                toleranceLabel={def.toleranceLabel}
                explanation={def.explanation}
                analytic={done ? fmtValue(done.analytic, def.digits) : "—"}
                computed={done ? fmtValue(done.computed, def.digits) : state.status === "running" ? "computing" : "—"}
                error={done ? fmtPercent(done.relativeError) : "—"}
                detail={
                  state.status === "error"
                    ? state.message
                    : done?.detail ?? ""
                }
                isError={state.status === "error"}
                state={state}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FragmentRow(props: {
  quantity: string;
  analyticLabel: string;
  unit: string;
  toleranceLabel: string;
  explanation: string;
  analytic: string;
  computed: string;
  error: string;
  detail: string;
  isError: boolean;
  state: RowState;
}) {
  return (
    <>
      <tr>
        <td style={{ ...cell, textAlign: "left", whiteSpace: "normal" }}>
          <span style={{ fontWeight: 300 }}>{props.quantity}</span>
          <span style={{ color: palette.faint, marginLeft: "0.6rem", fontSize: "0.78rem" }}>
            {props.analyticLabel}
          </span>
        </td>
        <td style={{ ...cell, ...mono, color: palette.muted }}>
          {props.analytic}
          {props.analytic !== "—" && (
            <span style={{ color: palette.faint }}> {props.unit}</span>
          )}
        </td>
        <td style={{ ...cell, ...mono, color: palette.text }}>
          {props.computed}
          {props.computed !== "—" && props.computed !== "computing" && (
            <span style={{ color: palette.faint }}> {props.unit}</span>
          )}
        </td>
        <td style={{ ...cell, ...mono, color: palette.amber }}>{props.error}</td>
        <td style={{ ...cell, ...mono, color: palette.faint }}>{props.toleranceLabel}</td>
        <td style={{ ...cell, fontSize: "1rem" }}>
          <StatusMark state={props.state} />
        </td>
      </tr>
      <tr>
        {/* The 1px maxWidth keeps this full-width cell from stretching the
            table; combined with normal white space it forces the sentence to
            wrap to the width the numeric columns already established. */}
        <td
          colSpan={6}
          style={{
            padding: "0 0.9rem 1.1rem",
            color: props.isError ? palette.fail : palette.muted,
            fontWeight: 300,
            fontSize: "0.8rem",
            lineHeight: 1.55,
            borderBottom: `1px solid ${palette.rule}`,
            whiteSpace: "normal",
            maxWidth: "1px",
          }}
        >
          {props.explanation}
          {props.detail && (
            <span style={{ color: props.isError ? palette.fail : palette.faint }}>
              {" "}
              {props.detail}
            </span>
          )}
        </td>
      </tr>
    </>
  );
}
