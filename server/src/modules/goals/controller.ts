import {
  toPaise,
  type ContributionInput,
  type GoalInput,
  type GoalsQuery,
} from '@moneywise/shared';
import type { RequestHandler } from 'express';
import { userIdOf } from '../../middleware/requireAuth';
import { AppError } from '../../utils/errors';
import { contributionDto, goalDto, goalsDto } from './dto';
import * as service from './service';

const idOf = (p: Record<string, string | undefined>): string => p.id as string;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const writeOf = (g: GoalInput) => {
  const { target, ...rest } = g;
  return { ...rest, targetPaise: toPaise(target) };
};

export const list: RequestHandler = async (req, res, next) => {
  try {
    const { status } = req.query as unknown as GoalsQuery;
    res.json(goalsDto(await service.listGoals(userIdOf(req), status)));
  } catch (err) {
    next(err);
  }
};

export const create: RequestHandler = async (req, res, next) => {
  try {
    res
      .status(201)
      .json(goalDto(await service.createGoal(userIdOf(req), writeOf(req.body as GoalInput))));
  } catch (err) {
    next(err);
  }
};

export const update: RequestHandler = async (req, res, next) => {
  try {
    res.json(
      goalDto(
        await service.updateGoal(userIdOf(req), idOf(req.params), writeOf(req.body as GoalInput)),
      ),
    );
  } catch (err) {
    next(err);
  }
};

export const remove: RequestHandler = async (req, res, next) => {
  try {
    await service.deleteGoal(userIdOf(req), idOf(req.params));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

export const contributions: RequestHandler = async (req, res, next) => {
  try {
    const rows = await service.listContributions(userIdOf(req), idOf(req.params));
    res.json(rows.map(contributionDto));
  } catch (err) {
    next(err);
  }
};

export const contribute: RequestHandler = async (req, res, next) => {
  try {
    const { amount, contributedOn, note } = req.body as ContributionInput;
    const r = await service.addContribution(userIdOf(req), idOf(req.params), {
      amountPaise: toPaise(amount),
      contributedOn,
      note,
    });
    res.status(201).json({ contribution: contributionDto(r.contribution), goal: goalDto(r.goal) });
  } catch (err) {
    next(err);
  }
};

export const removeContribution: RequestHandler = async (req, res, next) => {
  try {
    const cid = req.params.cid ?? '';
    if (!UUID_RE.test(cid)) throw new AppError(404, 'NOT_FOUND', 'Record not found');
    res.json(goalDto(await service.removeContribution(userIdOf(req), idOf(req.params), cid)));
  } catch (err) {
    next(err);
  }
};
