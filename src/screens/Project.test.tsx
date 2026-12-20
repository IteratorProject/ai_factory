import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useFactory } from '../store/store';
import Project from './Project';

describe('Project screen', () => {
  beforeEach(() => {
    useFactory.getState().resetMock();
    useFactory.getState().navigate({ name: 'project', projectId: 'papertrade-v2' });
  });

  it('shows overall progress for papertrade-v2', () => {
    render(<Project />);
    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.getByText('4 of 10 tasks done')).toBeInTheDocument();
  });

  it('renders the 3 step cards in order: BUSINESS, DEV, MARKETING', () => {
    render(<Project />);
    const biz = screen.getByText('BUSINESS');
    const dev = screen.getByText('DEV');
    const mkt = screen.getByText('MARKETING');

    expect(biz.compareDocumentPosition(dev) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dev.compareDocumentPosition(mkt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('toggles task list on DEV to reveal Waitlist API', async () => {
    const user = userEvent.setup();
    render(<Project />);

    expect(screen.queryByText('Waitlist API')).not.toBeInTheDocument();

    const showButtons = screen.getAllByRole('button', { name: 'Show tasks' });
    await user.click(showButtons[1]); // DEV is the 2nd step

    expect(screen.getByText('Waitlist API')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide tasks' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('navigates to dev chat when clicking "Chat with dev-lead"', async () => {
    const user = userEvent.setup();
    render(<Project />);

    await user.click(screen.getByRole('button', { name: /Chat with dev-lead/i }));

    expect(useFactory.getState().route).toEqual({
      name: 'chat',
      projectId: 'papertrade-v2',
      departmentId: 'dev',
    });
  });

  it('removes the needs-you alert card when clicking "Upload files"', async () => {
    const user = userEvent.setup();
    render(<Project />);

    expect(
      screen.getByText('I need your logo and brand colours to make the ads.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Upload files' }));

    expect(
      screen.queryByText('I need your logo and brand colours to make the ads.'),
    ).not.toBeInTheDocument();
  });

  it('shows "Project not found" and a "Go home" button for an unknown projectId', async () => {
    const user = userEvent.setup();
    useFactory.getState().navigate({ name: 'project', projectId: 'does-not-exist' });
    render(<Project />);

    expect(screen.getByText('Project not found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go home' }));
    expect(useFactory.getState().route).toEqual({ name: 'home' });
  });
});
