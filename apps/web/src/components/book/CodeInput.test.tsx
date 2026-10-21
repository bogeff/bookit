import React, { useState } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CodeInput } from "./CodeInput";

/**
 * The component is controlled, so most tests drive it through a host that owns
 * the value — the same shape `ConfirmBooking` uses. Typing straight into the
 * boxes without a host would hide the bug these tests exist for: a keystroke
 * must build on the digits typed a moment earlier, not on whatever the last
 * render happened to close over.
 */
function Host({
  onComplete,
  initial = "",
  ...rest
}: {
  onComplete?: (code: string) => void;
  initial?: string;
  disabled?: boolean;
  error?: boolean;
}) {
  const [code, setCode] = useState(initial);
  return (
    <>
      <CodeInput value={code} onChange={setCode} onComplete={onComplete} label="code" {...rest} />
      <output data-testid="value">{code}</output>
    </>
  );
}

const boxes = () => screen.getAllByRole("textbox") as HTMLInputElement[];
const valueOf = () => screen.getByTestId("value").textContent;

/** Type one digit per box, exactly as a fast typist or an autofill would. */
function typeCode(code: string) {
  for (let i = 0; i < code.length; i++) {
    fireEvent.change(boxes()[i], { target: { value: code[i] } });
  }
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("CodeInput", () => {
  it("renders one box per digit", () => {
    render(<Host />);
    expect(boxes()).toHaveLength(6);
  });

  it("honours a custom length", () => {
    render(<CodeInput value="" onChange={vi.fn()} length={4} />);
    expect(screen.getAllByRole("textbox")).toHaveLength(4);
  });

  // The regression this component was rewritten for: six quick keystrokes used
  // to collapse to a single digit, because each change rebuilt the array from a
  // stale render closure.
  it("keeps every digit when the whole code is typed in one burst", () => {
    render(<Host />);
    typeCode("000000");
    expect(valueOf()).toBe("000000");
    expect(boxes().map((b) => b.value)).toEqual(["0", "0", "0", "0", "0", "0"]);
  });

  it("keeps distinct digits in order", () => {
    render(<Host />);
    typeCode("123456");
    expect(valueOf()).toBe("123456");
  });

  it("advances focus as each digit is typed", () => {
    render(<Host />);
    fireEvent.change(boxes()[0], { target: { value: "7" } });
    expect(document.activeElement).toBe(boxes()[1]);
  });

  it("does not advance past the last box", () => {
    render(<Host initial="12345" />);
    boxes()[5].focus();
    fireEvent.change(boxes()[5], { target: { value: "6" } });
    expect(document.activeElement).toBe(boxes()[5]);
  });

  it("fires onComplete once the final digit lands", () => {
    const onComplete = vi.fn();
    render(<Host onComplete={onComplete} />);
    typeCode("000000");
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith("000000");
  });

  it("does not fire onComplete while the code is incomplete", () => {
    const onComplete = vi.fn();
    render(<Host onComplete={onComplete} />);
    typeCode("00000");
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("ignores non-digit input", () => {
    render(<Host />);
    fireEvent.change(boxes()[0], { target: { value: "a" } });
    expect(valueOf()).toBe("");
    expect(boxes()[0].value).toBe("");
  });

  it("keeps only the last character when a box already holds a digit", () => {
    render(<Host initial="1" />);
    fireEvent.change(boxes()[0], { target: { value: "19" } });
    expect(boxes()[0].value).toBe("9");
  });

  it("steps back on Backspace in an empty box", () => {
    render(<Host initial="12" />);
    boxes()[2].focus();
    fireEvent.keyDown(boxes()[2], { key: "Backspace" });
    expect(document.activeElement).toBe(boxes()[1]);
  });

  it("stays put on Backspace in a filled box", () => {
    render(<Host initial="12" />);
    boxes()[1].focus();
    fireEvent.keyDown(boxes()[1], { key: "Backspace" });
    expect(document.activeElement).toBe(boxes()[1]);
  });

  it("moves with the arrow keys", () => {
    render(<Host />);
    boxes()[2].focus();
    fireEvent.keyDown(boxes()[2], { key: "ArrowRight" });
    expect(document.activeElement).toBe(boxes()[3]);
    fireEvent.keyDown(boxes()[3], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(boxes()[2]);
  });

  it("fills every box from a pasted code and completes", () => {
    const onComplete = vi.fn();
    render(<Host onComplete={onComplete} />);
    fireEvent.paste(boxes()[0], {
      clipboardData: { getData: () => "428193" },
    });
    expect(valueOf()).toBe("428193");
    expect(onComplete).toHaveBeenCalledWith("428193");
  });

  it("strips separators out of a pasted code", () => {
    render(<Host />);
    fireEvent.paste(boxes()[0], {
      clipboardData: { getData: () => "42-81 93" },
    });
    expect(valueOf()).toBe("428193");
  });

  it("ignores a paste with no digits", () => {
    render(<Host />);
    fireEvent.paste(boxes()[0], {
      clipboardData: { getData: () => "hello" },
    });
    expect(valueOf()).toBe("");
  });

  it("follows the parent when it clears the code after a failure", () => {
    function Clearing() {
      const [code, setCode] = useState("123456");
      return (
        <>
          <CodeInput value={code} onChange={setCode} label="code" />
          <button type="button" onClick={() => setCode("")}>
            clear
          </button>
        </>
      );
    }
    render(<Clearing />);
    expect(boxes()[0].value).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "clear" }));
    expect(boxes().map((b) => b.value)).toEqual(["", "", "", "", "", ""]);
  });

  it("disables every box when disabled", () => {
    render(<Host disabled />);
    boxes().forEach((b) => expect(b).toBeDisabled());
  });

  it("marks the boxes invalid on error", () => {
    render(<Host error initial="1" />);
    boxes().forEach((b) => expect(b).toHaveAttribute("aria-invalid", "true"));
  });

  it("labels each box for screen readers", () => {
    render(<Host />);
    expect(screen.getByLabelText("1 / 6")).toBeInTheDocument();
    expect(screen.getByLabelText("6 / 6")).toBeInTheDocument();
  });
});
