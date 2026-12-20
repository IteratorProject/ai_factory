import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useFactory } from '../store/store';
import LeadChat from './LeadChat';

describe('LeadChat', () => {
  beforeEach(() => {
    useFactory.getState().resetMock();
    useFactory.getState().navigate({
      name: 'chat',
      projectId: 'papertrade-v2',
      departmentId: 'dev',
    });
  });

  it('shows the 3 leads, existing dev messages, and PaperTrade v1 event', () => {
    render(<LeadChat />);

    expect(screen.getByRole('button', { name: /biz-lead/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dev-lead/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mkt-lead/i })).toBeInTheDocument();

    expect(
      screen.getByText('The landing page is about half done. Next is the pricing table, then the waitlist form.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Put the waitlist form above the pricing table.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('OK. I moved the form up and told frontend. The tests will check the new order.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/dev-lead asked PaperTrade v1 for its analytics event list/),
    ).toBeInTheDocument();
    expect(screen.getByText('✓ shared, read-only')).toBeInTheDocument();
  });

  it('adds the message and a lead reply when typing and pressing Enter', async () => {
    const user = userEvent.setup();
    render(<LeadChat />);

    const input = screen.getByLabelText('Message to dev-lead');
    await user.type(input, 'Move the form up{Enter}');

    expect(input).toHaveValue('');
    expect(screen.getByText('Move the form up')).toBeInTheDocument();
    expect(
      screen.getAllByText('Got it. I will update the plan and tell the team.').length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('fills the input when clicking a quick chip', async () => {
    const user = userEvent.setup();
    render(<LeadChat />);

    await user.click(screen.getByRole('button', { name: 'Pause this step' }));

    expect(screen.getByLabelText('Message to dev-lead')).toHaveValue('Pause this step: ');
  });

  it('navigates to the marketing chat when clicking mkt-lead', async () => {
    const user = userEvent.setup();
    render(<LeadChat />);

    await user.click(screen.getByRole('button', { name: /mkt-lead/i }));

    expect(useFactory.getState().route).toEqual({
      name: 'chat',
      projectId: 'papertrade-v2',
      departmentId: 'marketing',
    });
  });

  it('shows Chat not found and Go home for an unknown project or department', async () => {
    const user = userEvent.setup();
    useFactory.getState().navigate({
      name: 'chat',
      projectId: 'does-not-exist',
      departmentId: 'dev',
    });
    render(<LeadChat />);

    expect(screen.getByText('Chat not found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go home' }));
    expect(useFactory.getState().route).toEqual({ name: 'home' });
  });
});
