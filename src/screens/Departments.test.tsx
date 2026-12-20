import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALL_EFFORTS, ROLE_PRESETS } from '../catalog';
import { useFactory } from '../store/store';
import Departments from './Departments';

describe('Departments screen', () => {
  beforeEach(() => {
    useFactory.getState().resetMock();
    useFactory.getState().navigate({ name: 'departments' });
  });

  it('defaults to BUSINESS with biz-lead selected', () => {
    render(<Departments />);

    const bizTab = screen.getByRole('button', { name: 'BUSINESS' });
    expect(bizTab).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('BUSINESS · ORG')).toBeInTheDocument();

    const bizLeadCard = screen.getByRole('button', { name: /biz-lead/i });
    expect(bizLeadCard).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: 'biz-lead' })).toBeInTheDocument();
  });

  it('switches to DEV tab and shows all dev agents', async () => {
    const user = userEvent.setup();
    render(<Departments />);

    await user.click(screen.getByRole('button', { name: 'DEV' }));

    expect(useFactory.getState().route).toEqual({
      name: 'departments',
      departmentId: 'dev',
    });
    expect(screen.getByText('DEV · ORG')).toBeInTheDocument();
    const orgSection = screen.getByText('DEV · ORG').closest('section')!;
    for (const name of ['dev-lead', 'frontend', 'backend', 'tester', 'docs']) {
      expect(within(orgSection).getByRole('button', { name: new RegExp(name, 'i') })).toBeInTheDocument();
    }
  });

  it('enables all efforts for Claude, disables for OpenCode, and saves effort null', async () => {
    const user = userEvent.setup();
    useFactory.getState().navigate({ name: 'departments', departmentId: 'dev' });
    render(<Departments />);

    const orgSection = screen.getByText('DEV · ORG').closest('section')!;
    await user.click(within(orgSection).getByRole('button', { name: /tester/i }));
    expect(screen.getByRole('heading', { name: 'tester' })).toBeInTheDocument();

    const settings = screen.getByRole('complementary');
    await user.click(within(settings).getByRole('button', { name: 'Claude' }));
    for (const effort of ALL_EFFORTS) {
      expect(within(settings).getByRole('button', { name: effort })).toBeEnabled();
    }

    await user.click(within(settings).getByRole('button', { name: 'OpenCode' }));
    for (const effort of ALL_EFFORTS) {
      expect(within(settings).getByRole('button', { name: effort })).toBeDisabled();
    }

    await user.click(within(settings).getByRole('button', { name: 'Save agent' }));
    expect(within(settings).getByText('Saved')).toBeInTheDocument();

    const savedTester = useFactory.getState().agents.find((a) => a.id === 'tester');
    expect(savedTester?.provider).toBe('opencode');
    expect(savedTester?.effort).toBeNull();
  });

  it('fills the instructions textarea when clicking the Tester preset', async () => {
    const user = userEvent.setup();
    useFactory.getState().navigate({
      name: 'departments',
      departmentId: 'dev',
      agentId: 'frontend',
    });
    render(<Departments />);

    const testerPreset = ROLE_PRESETS.find((p) => p.id === 'tester')!;
    await user.click(screen.getByRole('button', { name: 'Tester' }));

    const textarea = screen.getByLabelText('ROLE INSTRUCTIONS');
    expect(textarea).toHaveValue(testerPreset.instructions);
  });
});
