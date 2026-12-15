import type { PublicUser } from '../../../domain/entities';
import { toPublic } from '../../../domain/shared/entity';
import { DESCRIPTORS } from '../../../domain/entities';
import { AuthenticationError, NotFoundError, ValidationError } from '../../../domain/shared/errors';
import { normalizeEmail } from '../../../domain/shared/value-objects/email';
import type {
  AuthenticateUseCase, GetCurrentUserUseCase, LoginResult, LoginUseCase,
} from '../../ports/inbound/app-use-cases';
import type { RepositoryMap } from '../../ports/outbound/repositories';
import type { Clock, PasswordHasher, TokenService } from '../../ports/outbound/services.ports';
import type { UnitOfWork } from '../../ports/outbound/unit-of-work.port';
import type { Actor } from '../../security/actor';

const INVALID_CREDENTIALS = 'Invalid email or password';

export class Login implements LoginUseCase {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly repositories: RepositoryMap,
    private readonly unitOfWork: UnitOfWork,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly clock: Clock,
  ) {}

  async execute({ email, password }: Parameters<LoginUseCase['execute']>[0]): Promise<LoginResult> {
    if (typeof email !== 'string' || email.trim() === '') throw ValidationError.single('email', 'is required');
    if (typeof password !== 'string' || password === '') throw ValidationError.single('password', 'is required');

    const user = await this.repositories.users.findOne({ email: normalizeEmail(email) });
    // Always verify against *a* hash so unknown e-mails and wrong passwords take similar time.
    const valid = await this.hasher.verify(password, user?.password_hash ?? (await this.getDummyHash()));
    if (!user || !valid || user.status !== 'active') throw new AuthenticationError(INVALID_CREDENTIALS);
    const role = await this.repositories.roles.findById(user.role_id);
    if (!role) throw new AuthenticationError(INVALID_CREDENTIALS);

    const loggedIn = await this.unitOfWork.run(() =>
      this.repositories.users.update({ ...user, last_login_at: this.clock.now() }),
    );
    const issued = await this.tokens.issue({ userId: user.user_id, role: role.name });
    return { token: issued.token, expiresAt: issued.expiresAt, user: toPublic(DESCRIPTORS.users, loggedIn) as PublicUser, role: role.name };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash('not-a-real-password');
    return this.dummyHash;
  }
}

/** Turns a bearer token into the Actor, re-checking the user and role in the database. */
export class Authenticate implements AuthenticateUseCase {
  constructor(
    private readonly repositories: RepositoryMap,
    private readonly tokens: TokenService,
  ) {}

  async execute({ token }: Parameters<AuthenticateUseCase['execute']>[0]): Promise<Actor> {
    const claims = await this.tokens.verify(token);
    if (!claims) throw new AuthenticationError('The access token is invalid or has expired');
    const user = await this.repositories.users.findById(claims.userId);
    if (!user || user.status !== 'active') throw new AuthenticationError('This account is not active');
    const role = await this.repositories.roles.findById(user.role_id);
    if (!role) throw new AuthenticationError('This account has no valid role');
    return { userId: user.user_id, role: role.name };
  }
}

export class GetCurrentUser implements GetCurrentUserUseCase {
  constructor(private readonly repositories: RepositoryMap) {}

  async execute({ actor }: Parameters<GetCurrentUserUseCase['execute']>[0]) {
    const user = await this.repositories.users.findById(actor.userId);
    if (!user) throw new NotFoundError('User', actor.userId);
    const warehouses = await this.repositories['user-warehouses'].findMany({ where: { user_id: user.user_id } });
    return { user: toPublic(DESCRIPTORS.users, user) as PublicUser, role: actor.role, warehouses };
  }
}
