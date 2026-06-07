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

  it('edits the selected player name', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('Player name'), { target: { value: 'Captain Test' } });
    expect(screen.getByRole('button', { name: /Captain Test/ })).toBeInTheDocument();
  });
});
