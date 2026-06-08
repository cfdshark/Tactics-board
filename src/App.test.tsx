import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('App', () => {
  it('renders the primary team board by default', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Soccer Tactics Board' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /,/ })).toHaveLength(11);
    expect(screen.queryByLabelText('Opponent formation')).not.toBeInTheDocument();
  });

  it('toggles opponent players on and off', () => {
    render(<App />);

    fireEvent.click(screen.getByLabelText('Show opponent'));
    expect(screen.getAllByRole('button', { name: /,/ })).toHaveLength(22);
    expect(screen.getByLabelText('Opponent formation')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Show opponent'));
    expect(screen.getAllByRole('button', { name: /,/ })).toHaveLength(11);
    expect(screen.queryByLabelText('Opponent formation')).not.toBeInTheDocument();
  });

  it('toggles the ball on and off', () => {
    render(<App />);

    expect(screen.queryByRole('button', { name: 'Ball' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Show ball'));
    expect(screen.getByRole('button', { name: 'Ball' })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Show ball'));
    expect(screen.queryByRole('button', { name: 'Ball' })).not.toBeInTheDocument();
  });

  it('loads tutorial 1 as a ball-control animation preset', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Tutorial 1/i }));

    expect(screen.getByRole('button', { name: 'Ball' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Keyframes' })).toBeInTheDocument();
    expect(screen.getByText('Touch 1: Receive')).toBeInTheDocument();
    expect(screen.getByText('Touch 4: Accelerate')).toBeInTheDocument();
  });

  it('loads tutorial 2 as a team build-up animation preset', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Tutorial 2/i }));

    expect(screen.getByRole('button', { name: 'Ball' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Keyframes' })).toBeInTheDocument();
    expect(screen.getByText('1. GK starts possession')).toBeInTheDocument();
    expect(screen.getByText('4. Midfield receives')).toBeInTheDocument();
    expect(screen.getByText('7. Striker finish')).toBeInTheDocument();
  });

  it('moves players between tutorial 2 keyframes', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Tutorial 2/i }));
    expect(screen.getByRole('button', { name: 'Screen, DM' })).toHaveStyle({ left: '38%', top: '50%' });

    fireEvent.click(screen.getByText('4. Midfield receives'));

    expect(screen.getByRole('button', { name: 'Screen, DM' })).toHaveStyle({ left: '45%', top: '50%' });
  });

  it('edits the selected player name', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('Player name'), { target: { value: 'Captain Test' } });
    expect(screen.getByRole('button', { name: /Captain Test/ })).toBeInTheDocument();
  });
});
