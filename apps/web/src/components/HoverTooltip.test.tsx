import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HoverTooltip } from './HoverTooltip';

// Helper: return the outermost <span> wrapping the trigger children.
// (HoverTooltip renders a <span ref={ref}> that wraps children.)
function getTrigger(text: string): HTMLElement {
  return screen.getByText(text).closest('span') as HTMLElement;
}

describe('HoverTooltip — basic show / hide', () => {
  it('renders children without showing the tooltip initially', () => {
    render(<HoverTooltip label="My tooltip">hover me</HoverTooltip>);
    expect(screen.getByText('hover me')).toBeInTheDocument();
    expect(screen.queryByText('My tooltip')).not.toBeInTheDocument();
  });

  it('shows the tooltip when the trigger is hovered', () => {
    render(<HoverTooltip label="My tooltip">hover me</HoverTooltip>);
    fireEvent.mouseEnter(getTrigger('hover me'));
    expect(screen.getByText('My tooltip')).toBeInTheDocument();
  });

  it('hides the tooltip when the mouse leaves', () => {
    render(<HoverTooltip label="My tooltip">hover me</HoverTooltip>);
    const trigger = getTrigger('hover me');
    fireEvent.mouseEnter(trigger);
    expect(screen.getByText('My tooltip')).toBeInTheDocument();
    fireEvent.mouseLeave(trigger);
    expect(screen.queryByText('My tooltip')).not.toBeInTheDocument();
  });

  it('supports multiple show / hide cycles without stale state', () => {
    render(<HoverTooltip label="multi-cycle">X</HoverTooltip>);
    const trigger = getTrigger('X');

    for (let i = 0; i < 3; i++) {
      fireEvent.mouseEnter(trigger);
      expect(screen.getByText('multi-cycle')).toBeInTheDocument();
      fireEvent.mouseLeave(trigger);
      expect(screen.queryByText('multi-cycle')).not.toBeInTheDocument();
    }
  });
});

describe('HoverTooltip — tooltip positioning (position: fixed)', () => {
  it('uses position:fixed so it escapes overflow containers', () => {
    render(<HoverTooltip label="Overflow test">X</HoverTooltip>);
    fireEvent.mouseEnter(getTrigger('X'));
    const tooltip = screen.getByText('Overflow test');
    expect(tooltip.style.position).toBe('fixed');
  });

  it('applies a z-index high enough to float above table overlays', () => {
    render(<HoverTooltip label="z-index test">X</HoverTooltip>);
    fireEvent.mouseEnter(getTrigger('X'));
    const tooltip = screen.getByText('z-index test');
    expect(Number(tooltip.style.zIndex)).toBeGreaterThanOrEqual(9000);
  });

  it('positions the tooltip to the right of and vertically centred on the trigger', () => {
    render(<HoverTooltip label="pos test">X</HoverTooltip>);
    const trigger = getTrigger('X');

    // Give the trigger a predictable bounding rect
    Object.defineProperty(trigger, 'getBoundingClientRect', {
      value: () => ({
        top: 100, bottom: 120, left: 150, right: 200, width: 50, height: 20,
      }),
      configurable: true,
    });

    fireEvent.mouseEnter(trigger);
    const tooltip = screen.getByText('pos test');

    // left = rect.right (200) + 8 = 208
    expect(Number(tooltip.style.left.replace('px', ''))).toBeCloseTo(208, 0);
    // top = rect.top (100) + height/2 (10) = 110
    expect(Number(tooltip.style.top.replace('px', ''))).toBeCloseTo(110, 0);
  });

  it('applies translateY(-50%) so the tooltip is vertically centred', () => {
    render(<HoverTooltip label="translate test">X</HoverTooltip>);
    fireEvent.mouseEnter(getTrigger('X'));
    const tooltip = screen.getByText('translate test');
    expect(tooltip.style.transform).toContain('translateY(-50%)');
  });
});

describe('HoverTooltip — label and className', () => {
  it('renders the exact label text passed via the label prop', () => {
    const label = 'Onboarding has been completed';
    render(<HoverTooltip label={label}><span>✓</span></HoverTooltip>);
    fireEvent.mouseEnter(screen.getByText('✓').closest('span')!);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('passes the className through to the trigger wrapper span', () => {
    render(
      <HoverTooltip label="test" className="shrink-0 text-emerald-500">
        X
      </HoverTooltip>,
    );
    const trigger = getTrigger('X');
    expect(trigger.className).toContain('shrink-0');
    expect(trigger.className).toContain('text-emerald-500');
  });

  it('uses the default empty className when none is supplied', () => {
    render(<HoverTooltip label="test">X</HoverTooltip>);
    // Should not throw and the wrapper span should still have the base classes
    const trigger = getTrigger('X');
    expect(trigger.className).toContain('inline-flex');
  });

  it('does not render the tooltip span in the DOM when hidden', () => {
    const { container } = render(<HoverTooltip label="hidden">X</HoverTooltip>);
    // Only one span should exist (the trigger) when hidden
    const spans = container.querySelectorAll('span');
    expect(spans.length).toBe(1);
  });

  it('renders exactly two spans while the tooltip is visible', () => {
    const { container } = render(<HoverTooltip label="visible">X</HoverTooltip>);
    fireEvent.mouseEnter(getTrigger('X'));
    const spans = container.querySelectorAll('span');
    expect(spans.length).toBe(2);
  });
});
