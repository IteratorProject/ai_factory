import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { useFactory } from '../store/store';

beforeEach(() => {
  useFactory.getState().resetMock();
  useFactory.setState({ route: { name: 'home' } });
});

describe('App shell', () => {
  it('clicking the New project rail button sets route new and renders NewProject', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText(/GOOD (MORNING|AFTERNOON|EVENING),/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New project' }));

    expect(useFactory.getState().route).toEqual({ name: 'new' });
    expect(screen.getByRole('heading', { name: 'NEW PROJECT' })).toBeInTheDocument();
  });

  it('ctrl+p opens the command palette, typing "dep" + Enter navigates to departments and closes it', async () => {
    const user = userEvent.setup();
    render(<App />);

    fireEvent.keyDown(window, { key: 'p', ctrlKey: true });

    const dialog = screen.getByRole('dialog', { name: 'Commands' });
    expect(dialog).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: 'Search commands' });
    expect(input).toHaveFocus();

    await user.type(input, 'dep');
    await user.keyboard('{Enter}');

    expect(useFactory.getState().route).toEqual({ name: 'departments' });
    expect(screen.getByRole('heading', { name: 'DEPARTMENTS' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Commands' })).not.toBeInTheDocument();
  });

  it('Escape closes the command palette', () => {
    render(<App />);

    fireEvent.keyDown(window, { key: 'p', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Commands' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Commands' })).not.toBeInTheDocument();
  });

  it('pressing "n" on the page goes to new, but typing "n" inside an input does not', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <>
        <App />
        <input aria-label="Other input" />
      </>,
    );

    const otherInput = screen.getByRole('textbox', { name: 'Other input' });
    await user.click(otherInput);
    await user.keyboard('n');
    expect(useFactory.getState().route).toEqual({ name: 'home' });

    otherInput.blur();
    fireEvent.keyDown(container, { key: 'n' });
    expect(useFactory.getState().route).toEqual({ name: 'new' });
  });
});
