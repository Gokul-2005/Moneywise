import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as dashboardApi from '../../api/dashboard';
import { dashboard } from '../../test/fixtures';
import { apiError, renderApp, TEST_SESSION } from '../../test/utils';

vi.mock('../../api/auth');
vi.mock('../../api/dashboard');
const mocked = vi.mocked(authApi);

beforeEach(() => {
  vi.resetAllMocks();
  // Default: no existing session (refresh cookie absent/expired).
  mocked.restoreSession.mockRejectedValue(apiError(401, 'REFRESH_INVALID'));
  mocked.logout.mockResolvedValue();
  mocked.me.mockResolvedValue(TEST_SESSION.user);
  vi.mocked(dashboardApi.getDashboardSummary).mockResolvedValue(dashboard());
});

describe('Register page', () => {
  it('TC-AUTH-03 shows a field error for a password under 8 characters and does not call the API', async () => {
    const user = userEvent.setup();
    renderApp('/register');

    await user.type(await screen.findByLabelText('Name'), 'Asha');
    await user.type(screen.getByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
    expect(mocked.register).not.toHaveBeenCalled();
  });

  it('TC-AUTH-01 registers and lands on the app shell, signed in', async () => {
    const user = userEvent.setup();
    mocked.register.mockResolvedValue(TEST_SESSION);
    renderApp('/register');

    await user.type(await screen.findByLabelText('Name'), 'Asha Rao');
    await user.type(screen.getByLabelText('Email'), 'Asha@Example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    // Uses the SAME shared Zod schema as the server, so the email is normalised before sending.
    expect(mocked.register).toHaveBeenCalledWith({
      name: 'Asha Rao',
      email: 'asha@example.com',
      password: 'password123',
    });
    expect(screen.getByTestId('sidebar-user-name')).toHaveTextContent('Asha Rao');
  });

  it('TC-AUTH-02 shows an email field error when the email is already registered', async () => {
    const user = userEvent.setup();
    mocked.register.mockRejectedValue(apiError(409, 'EMAIL_TAKEN'));
    renderApp('/register');

    await user.type(await screen.findByLabelText('Name'), 'Asha');
    await user.type(screen.getByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('maps server-side field details onto the matching inputs', async () => {
    const user = userEvent.setup();
    mocked.register.mockRejectedValue(
      apiError(422, 'VALIDATION_ERROR', 'Invalid request', [
        { field: 'name', message: 'Name is taken by robots' },
      ]),
    );
    renderApp('/register');

    await user.type(await screen.findByLabelText('Name'), 'Asha');
    await user.type(screen.getByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Name is taken by robots')).toBeInTheDocument();
  });

  it('links to the login page', async () => {
    renderApp('/register');
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });
});

describe('Login page', () => {
  it('requires email and password', async () => {
    const user = userEvent.setup();
    renderApp('/login');

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(mocked.login).not.toHaveBeenCalled();
  });

  it('TC-AUTH-04 signs in and opens the dashboard', async () => {
    const user = userEvent.setup();
    mocked.login.mockResolvedValue(TEST_SESSION);
    renderApp('/login');

    await user.type(await screen.findByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(mocked.login).toHaveBeenCalledWith({
      email: 'asha@example.com',
      password: 'password123',
    });
  });

  it('TC-AUTH-05 shows a generic message for wrong credentials', async () => {
    const user = userEvent.setup();
    mocked.login.mockRejectedValue(
      apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
    );
    renderApp('/login');

    await user.type(await screen.findByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    // Does not reveal which field was wrong.
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Password')).not.toHaveAttribute('aria-invalid');
  });

  it('returns to the page the visitor originally asked for after signing in', async () => {
    const user = userEvent.setup();
    mocked.login.mockResolvedValue(TEST_SESSION);
    renderApp('/bills');

    await user.type(await screen.findByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Bills & Reminders' })).toBeInTheDocument();
  });

  it('TC-AUTH-06 shows the server’s rate-limit message on 429', async () => {
    const user = userEvent.setup();
    mocked.login.mockRejectedValue(
      apiError(429, 'RATE_LIMITED', 'Too many login attempts. Please try again later.'),
    );
    renderApp('/login');

    await user.type(await screen.findByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'whatever');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many login attempts');
  });

  it('TC-AUTH-04 a returning visitor with a valid refresh cookie is signed in on load and skips the login page', async () => {
    mocked.restoreSession.mockResolvedValue(TEST_SESSION);
    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
  });
});

describe('Sign out', () => {
  it('TC-AUTH-08 signing out calls the API, returns to /login and protects the app again', async () => {
    const user = userEvent.setup();
    mocked.restoreSession.mockResolvedValue(TEST_SESSION);
    renderApp('/settings');

    await user.click(await screen.findByRole('button', { name: 'Sign Out' }));

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(mocked.logout).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('sidebar-user-name')).not.toBeInTheDocument());
  });

  it('signs out locally even if the logout request fails', async () => {
    const user = userEvent.setup();
    mocked.restoreSession.mockResolvedValue(TEST_SESSION);
    mocked.logout.mockRejectedValue(apiError(500, 'INTERNAL'));
    renderApp('/settings');

    await user.click(await screen.findByRole('button', { name: 'Sign Out' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
