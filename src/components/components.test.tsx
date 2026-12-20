import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  Button,
  Card,
  DotBar,
  DotTitle,
  KeyHint,
  Label,
  PromptBox,
  RobotAvatar,
  StatusIcon,
  StatusText,
} from './index';

describe('DotBar', () => {
  it('renders expected dot colour counts and aria-label for 10 dots', () => {
    render(
      <DotBar
        progress={{ done: 4, working: 3, needsYou: 1, waiting: 2, total: 10, pct: 40 }}
        dots={10}
      />,
    );

    const bar = screen.getByRole('img', { name: '4 of 10 tasks done' });
    const dots = Array.from(bar.children) as HTMLElement[];
    expect(dots).toHaveLength(10);

    const colors = dots.map((el) => el.style.background);
    expect(colors).toEqual([
      'var(--green)',
      'var(--green)',
      'var(--green)',
      'var(--green)',
      'var(--fg)',
      'var(--fg)',
      'var(--fg)',
      'var(--red-text)',
      'var(--s4)',
      'var(--s4)',
    ]);
  });

  it('renders all s4 dots when total is 0', () => {
    render(
      <DotBar
        progress={{ done: 0, working: 0, needsYou: 0, waiting: 0, total: 0, pct: 0 }}
        dots={5}
      />,
    );

    const bar = screen.getByRole('img', { name: '0 of 0 tasks done' });
    const dots = Array.from(bar.children) as HTMLElement[];
    expect(dots).toHaveLength(5);
    expect(dots.every((el) => el.style.background === 'var(--s4)')).toBe(true);
  });
});

describe('RobotAvatar', () => {
  it('uses red antenna tip for leader and fg otherwise', () => {
    const { container, rerender } = render(<RobotAvatar mood="working" leader />);
    const tip = container.querySelector('circle');
    expect(tip).toHaveAttribute('fill', 'var(--red)');

    rerender(<RobotAvatar mood="working" />);
    expect(container.querySelector('circle')).toHaveAttribute('fill', 'var(--fg)');
  });

  it('renders eye shapes and colours for each mood', () => {
    const cases = [
      { mood: 'working' as const, rx: '2.6', ry: '2.6', fill: 'var(--fg)' },
      { mood: 'done' as const, rx: '3', ry: '1', fill: 'var(--green)' },
      { mood: 'idle' as const, rx: '3', ry: '0.9', fill: 'var(--grey)' },
      { mood: 'blocked' as const, rx: '2.6', ry: '2.6', fill: 'var(--red-text)' },
    ];

    for (const c of cases) {
      const { container, unmount } = render(<RobotAvatar mood={c.mood} />);
      const eyes = container.querySelectorAll('ellipse');
      expect(eyes).toHaveLength(2);
      eyes.forEach((eye) => {
        expect(eye).toHaveAttribute('rx', c.rx);
        expect(eye).toHaveAttribute('ry', c.ry);
        expect(eye).toHaveAttribute('fill', c.fill);
      });
      unmount();
    }
  });

  it('renders badge glyphs for done, working, and needs_you', () => {
    const { container, rerender } = render(<RobotAvatar mood="done" badge="done" />);
    expect(container.textContent).toBe('✓');

    rerender(<RobotAvatar mood="working" badge="working" />);
    expect(container.textContent).toBe('●');

    rerender(<RobotAvatar mood="blocked" badge="needs_you" />);
    expect(container.textContent).toBe('!');

    rerender(<RobotAvatar mood="idle" badge={null} />);
    expect(container.textContent).toBe('');
  });

  it('is aria-hidden unless title is given', () => {
    const { container, rerender } = render(<RobotAvatar mood="working" />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstElementChild).not.toHaveAttribute('role');

    rerender(<RobotAvatar mood="working" title="dev-lead" />);
    const img = screen.getByRole('img', { name: 'dev-lead' });
    expect(img).not.toHaveAttribute('aria-hidden');
  });
});

describe('Button', () => {
  it('renders a real button element for every variant', () => {
    const variants = ['primary', 'outline', 'dashed', 'ghost'] as const;
    for (const variant of variants) {
      const { unmount } = render(<Button variant={variant}>{variant}</Button>);
      const btn = screen.getByRole('button', { name: variant });
      expect(btn.tagName).toBe('BUTTON');
      expect(btn).toHaveAttribute('type', 'button');
      unmount();
    }
  });

  it('applies md and sm min heights', () => {
    const { rerender } = render(<Button size="md">Action</Button>);
    expect(screen.getByRole('button', { name: 'Action' })).toHaveStyle({ minHeight: '44px' });

    rerender(<Button size="sm">Action</Button>);
    expect(screen.getByRole('button', { name: 'Action' })).toHaveStyle({ minHeight: '36px' });
  });
});

describe('StatusIcon and StatusText', () => {
  it('renders expected StatusText labels', () => {
    const { rerender } = render(<StatusText status="done" />);
    expect(screen.getByText('DONE').style.color).toBe('var(--green)');

    rerender(<StatusText status="working" />);
    expect(screen.getByText('WORKING').style.color).toBe('var(--fg)');

    rerender(<StatusText status="needs_you" />);
    expect(screen.getByText('NEEDS YOU').style.color).toBe('var(--red-text)');

    rerender(<StatusText status="waiting" />);
    expect(screen.getByText('WAITING').style.color).toBe('var(--grey)');
  });

  it('renders aria-hidden StatusIcon glyphs', () => {
    const { container, rerender } = render(<StatusIcon status="done" />);
    expect(container.firstElementChild).toHaveTextContent('✓');
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');

    rerender(<StatusIcon status="working" />);
    expect(container.firstElementChild).toHaveTextContent('●');

    rerender(<StatusIcon status="needs_you" />);
    expect(container.firstElementChild).toHaveTextContent('!');

    rerender(<StatusIcon status="waiting" />);
    expect(container.firstElementChild).toHaveTextContent('○');
  });
});

describe('Card, Label, DotTitle, PromptBox, KeyHint', () => {
  it('renders Card default and alert tones', () => {
    const { rerender } = render(<Card>Hello</Card>);
    expect(screen.getByText('Hello').style.background).toBe('var(--s1)');

    rerender(<Card tone="alert">Alert</Card>);
    const alertCard = screen.getByText('Alert');
    expect(alertCard.style.background).toBe('var(--red-bg)');
    expect(alertCard.style.border).toBe('1px solid var(--red)');
  });

  it('renders Label with requested element', () => {
    render(<Label as="h2">Steps</Label>);
    const heading = screen.getByRole('heading', { level: 2, name: 'Steps' });
    expect(heading).toHaveStyle({ textTransform: 'uppercase' });
  });

  it('renders DotTitle uppercase in Doto', () => {
    render(<DotTitle size={48}>Project</DotTitle>);
    const heading = screen.getByRole('heading', { level: 1, name: 'Project' });
    expect(heading).toHaveStyle({ fontSize: '48px', textTransform: 'uppercase' });
  });

  it('renders PromptBox with optional footer', () => {
    render(<PromptBox footer="hint text">Input area</PromptBox>);
    expect(screen.getByText('Input area')).toBeInTheDocument();
    expect(screen.getByText('hint text')).toBeInTheDocument();
  });

  it('renders KeyHint with keys and label', () => {
    render(<KeyHint keys="ctrl+p" label="commands" />);
    expect(screen.getByText('ctrl+p').style.color).toBe('var(--fg)');
    expect(screen.getByText('commands')).toBeInTheDocument();
  });
});
