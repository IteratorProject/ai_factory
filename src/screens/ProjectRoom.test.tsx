import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useFactory } from '../store/store';
import Home from './Home';
import Project from './Project';
import ProjectRoom from './ProjectRoom';

describe('ProjectRoom', () => {
  beforeEach(() => {
    useFactory.getState().resetMock();
    useFactory.getState().navigate({
      name: 'room',
      projectId: 'papertrade-v2',
    });
  });

  it('shows DIRECTION · v1, the 3 leads, the 4 mock messages, and the proposal card with Apply v2', () => {
    render(<ProjectRoom />);

    expect(screen.getByText('DIRECTION · v1')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: '@biz-lead' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '@dev-lead' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '@mkt-lead' })).toBeInTheDocument();

    expect(
      screen.getByText(
        'I want to test the Team plan with small trading clubs first, before the big ad campaign.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'From the business side: clubs are a good first market. The Team tier at $29 fits them; I would add a 14-day trial.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'For marketing: then the 2-week campaign should wait. I would start with direct outreach to 20 clubs.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'We wrote a proposal for direction v2 (biz-lead, mkt-lead). Nothing changes until you apply it.',
      ),
    ).toBeInTheDocument();

    expect(screen.getByText('PROPOSED DIRECTION · v2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply v2 ⏎' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep v1' })).toBeInTheDocument();
    expect(screen.getByText('− 2-week campaign')).toBeInTheDocument();
  });

  it('applies proposal v2, removes the card, updates header to v2, and adds system message', async () => {
    const user = userEvent.setup();
    render(<ProjectRoom />);

    await user.click(screen.getByRole('button', { name: 'Apply v2 ⏎' }));

    expect(screen.queryByText('PROPOSED DIRECTION · v2')).not.toBeInTheDocument();
    expect(screen.getByText('DIRECTION · v2')).toBeInTheDocument();
    expect(
      screen.getByText('You applied direction v2. Every lead re-plans from it.'),
    ).toBeInTheDocument();
  });

  it('closes the proposal card when clicking Keep v1', async () => {
    const user = userEvent.setup();
    render(<ProjectRoom />);

    await user.click(screen.getByRole('button', { name: 'Keep v1' }));

    expect(screen.queryByText('PROPOSED DIRECTION · v2')).not.toBeInTheDocument();
    expect(screen.getByText('DIRECTION · v1')).toBeInTheDocument();
    expect(screen.getByText('You kept direction v1.')).toBeInTheDocument();
  });

  it('adds the message and one reply from dev-lead for a dev question', async () => {
    const user = userEvent.setup();
    render(<ProjectRoom />);

    const input = screen.getByLabelText('Message to all leads');
    await user.type(input, 'Is the checkout page working?{Enter}');

    expect(input).toHaveValue('');
    expect(screen.getByText('Is the checkout page working?')).toBeInTheDocument();
    const room = useFactory.getState().rooms.find((r) => r.projectId === 'papertrade-v2')!;
    const added = room.messages.slice(4);
    expect(added).toHaveLength(2);
    expect(added[0].from).toBe('you');
    expect(added[1].from).toBe('dev-lead');
    expect(screen.getByText(added[1].text)).toBeInTheDocument();
  });

  it('fills the input when clicking the @mkt-lead chip', async () => {
    const user = userEvent.setup();
    render(<ProjectRoom />);

    await user.click(screen.getByRole('button', { name: '@mkt-lead' }));

    expect(screen.getByLabelText('Message to all leads')).toHaveValue('@mkt-lead ');
  });

  it('shows Room not found and Go home for an unknown project', async () => {
    const user = userEvent.setup();
    useFactory.getState().navigate({ name: 'room', projectId: 'does-not-exist' });
    render(<ProjectRoom />);

    expect(screen.getByText('Room not found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go home' }));
    expect(useFactory.getState().route).toEqual({ name: 'home' });
  });

  it('Project screen shows Project room and Direction v2 waits for you and navigates to room', async () => {
    const user = userEvent.setup();
    useFactory.getState().navigate({ name: 'project', projectId: 'papertrade-v2' });
    render(<Project />);

    expect(screen.getByText('Direction v2 waits for you')).toBeInTheDocument();
    const roomBtn = screen.getByRole('button', { name: 'Project room' });
    expect(roomBtn).toBeInTheDocument();

    await user.click(roomBtn);
    expect(useFactory.getState().route).toEqual({
      name: 'room',
      projectId: 'papertrade-v2',
    });
  });

  it('Home screen shows Direction v2 to review pill on papertrade-v2 card', () => {
    useFactory.getState().navigate({ name: 'home' });
    render(<Home />);

    expect(screen.getByText('Direction v2 to review')).toBeInTheDocument();
  });
});
