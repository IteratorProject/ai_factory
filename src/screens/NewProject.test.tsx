import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useFactory } from '../store/store';
import NewProject from './NewProject';

describe('NewProject screen', () => {
  beforeEach(() => {
    useFactory.getState().resetMock();
    useFactory.getState().navigate({ name: 'new' });
  });

  it('keeps Next disabled when done-when item is empty', async () => {
    const user = userEvent.setup();
    render(<NewProject />);

    const nextBtn = screen.getByRole('button', { name: /Next: departments/i });
    expect(nextBtn).toBeDisabled();

    await user.type(screen.getByLabelText(/WHAT IS THE WORK\?/i), 'Launch site');
    expect(nextBtn).toBeDisabled();

    await user.type(screen.getByLabelText('Done-when item 1'), 'Page is live');
    expect(nextBtn).toBeEnabled();
  });

  it('suggests departments, allows unticking, creates project, and navigates to it', async () => {
    const user = userEvent.setup();
    const initialCount = useFactory.getState().projects.length;
    render(<NewProject />);

    await user.type(
      screen.getByLabelText(/WHAT IS THE WORK\?/i),
      'Build a landing page and run ads',
    );
    await user.type(screen.getByLabelText(/WHY\? THE GOAL/i), 'Get 500 waitlist sign-ups');
    await user.type(screen.getByLabelText('Done-when item 1'), 'Landing page is live');
    await user.click(screen.getByRole('button', { name: '+ Add item' }));
    await user.type(screen.getByLabelText('Done-when item 2'), 'Ads have run for 2 weeks');

    await user.click(screen.getByRole('button', { name: /Next: departments/i }));

    expect(
      screen.getByText(/The dispatcher read your brief and suggests this order/i),
    ).toBeInTheDocument();

    const devCheckbox = screen.getByRole('checkbox', { name: /DEV/i });
    const marketingCheckbox = screen.getByRole('checkbox', { name: /MARKETING/i });
    expect(devCheckbox).toBeChecked();
    expect(marketingCheckbox).toBeChecked();

    await user.click(marketingCheckbox);
    expect(marketingCheckbox).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: /Start project/i }));

    const state = useFactory.getState();
    expect(state.projects).toHaveLength(initialCount + 1);
    const created = state.projects[state.projects.length - 1];
    expect(created.name).toBe('Build a landing page and run ads');
    expect(created.goal).toBe('Get 500 waitlist sign-ups');
    expect(created.doneWhen.map((d) => d.text)).toEqual([
      'Landing page is live',
      'Ads have run for 2 weeks',
    ]);
    expect(created.steps.map((s) => s.departmentId)).toEqual(['dev']);
    expect(state.route).toEqual({ name: 'project', projectId: created.id });
  });

  it('preserves form values when going back from step 2', async () => {
    const user = userEvent.setup();
    render(<NewProject />);

    await user.type(screen.getByLabelText(/WHAT IS THE WORK\?/i), 'Build a site');
    await user.type(screen.getByLabelText('Done-when item 1'), 'Site is live');
    await user.click(screen.getByRole('button', { name: /Next: departments/i }));

    await user.click(screen.getByRole('button', { name: /← Brief/i }));

    expect(screen.getByLabelText(/WHAT IS THE WORK\?/i)).toHaveValue('Build a site');
    expect(screen.getByLabelText('Done-when item 1')).toHaveValue('Site is live');
  });
});
