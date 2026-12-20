import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useFactory } from '../store/store';
import Home from './Home';

describe('Home', () => {
  beforeEach(() => {
    useFactory.getState().resetMock();
    useFactory.getState().navigate({ name: 'home' });
  });

  it('renders 4 project cards and 2 needs-you rows with mock data', () => {
    render(<Home />);

    expect(screen.getByRole('heading', { name: /NEEDS YOU · 2/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review' })).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: /PROJECTS · 4/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PaperTrade v2 launch/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /turbo-tails trailer/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Freelance pricing plan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PaperTrade v1/i })).toBeInTheDocument();
  });

  it('navigates to project route when clicking PaperTrade v2 launch card', async () => {
    const user = userEvent.setup();
    render(<Home />);

    await user.click(screen.getByRole('button', { name: /PaperTrade v2 launch/i }));

    expect(useFactory.getState().route).toEqual({
      name: 'project',
      projectId: 'papertrade-v2',
    });
  });

  it('navigates to new route when clicking + NEW PROJECT', async () => {
    const user = userEvent.setup();
    render(<Home />);

    await user.click(screen.getByRole('button', { name: '+ NEW PROJECT' }));

    expect(useFactory.getState().route).toEqual({ name: 'new' });
  });

  it('hides the needs-you section when there are no items', () => {
    useFactory.setState({ needsYou: [] });
    render(<Home />);

    expect(screen.queryByRole('heading', { name: /NEEDS YOU/i })).not.toBeInTheDocument();
  });
});
