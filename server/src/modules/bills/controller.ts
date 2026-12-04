import {
  toPaise,
  type BillInput,
  type BillPayInput,
  type BillPayResponse,
  type BillsQuery,
} from '@moneywise/shared';
import type { RequestHandler } from 'express';
import { userIdOf } from '../../middleware/requireAuth';
import { toDto as transactionDto } from '../transactions/controller';
import { billDto, billsDto, paymentDto } from './dto';
import * as service from './service';

const idOf = (p: Record<string, string | undefined>): string => p.id as string;

const writeOf = (b: BillInput) => {
  const { amount, ...rest } = b;
  return { ...rest, amountPaise: toPaise(amount) };
};

export const list: RequestHandler = async (req, res, next) => {
  try {
    const { status } = req.query as unknown as BillsQuery;
    res.json(billsDto(await service.listBills(userIdOf(req), status)));
  } catch (err) {
    next(err);
  }
};

export const create: RequestHandler = async (req, res, next) => {
  try {
    res
      .status(201)
      .json(billDto(await service.createBill(userIdOf(req), writeOf(req.body as BillInput))));
  } catch (err) {
    next(err);
  }
};

export const update: RequestHandler = async (req, res, next) => {
  try {
    res.json(
      billDto(
        await service.updateBill(userIdOf(req), idOf(req.params), writeOf(req.body as BillInput)),
      ),
    );
  } catch (err) {
    next(err);
  }
};

export const remove: RequestHandler = async (req, res, next) => {
  try {
    await service.deleteBill(userIdOf(req), idOf(req.params));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

export const pay: RequestHandler = async (req, res, next) => {
  try {
    const { paidOn, amount } = req.body as BillPayInput;
    const result = await service.payBill(userIdOf(req), idOf(req.params), {
      paidOn,
      amountPaise: amount === undefined ? undefined : toPaise(amount),
    });
    const body: BillPayResponse = {
      bill: billDto(result.view),
      payment: paymentDto(result.payment),
      transaction: transactionDto(result.transaction),
    };
    res.status(201).json(body);
  } catch (err) {
    next(err);
  }
};

export const payments: RequestHandler = async (req, res, next) => {
  try {
    res.json((await service.listPayments(userIdOf(req), idOf(req.params))).map(paymentDto));
  } catch (err) {
    next(err);
  }
};
