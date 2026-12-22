import { getAuthUser } from "../../middlewares/auth";
import { sendCreated, sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import type { TaxonomyService } from "./taxonomy.service";
import type { CreateTaxonomyInput, ListTaxonomyQuery, UpdateTaxonomyInput } from "./taxonomy.validation";

export function createTaxonomyController(service: TaxonomyService, label: string) {
  return {
    list: asyncHandler(async (req, res) => {
      const query = req.query as unknown as ListTaxonomyQuery;
      const { items, total } = await service.list(query);
      sendSuccess(res, { data: items, meta: { page: query.page, limit: query.limit, total } });
    }),

    getOne: asyncHandler(async (req, res) => {
      sendSuccess(res, { data: await service.get(String(req.params.id)) });
    }),

    create: asyncHandler(async (req, res) => {
      const item = await service.create(req, getAuthUser(req), req.body as CreateTaxonomyInput);
      sendCreated(res, { message: `${label} created successfully`, data: item });
    }),

    update: asyncHandler(async (req, res) => {
      const item = await service.update(req, getAuthUser(req), String(req.params.id), req.body as UpdateTaxonomyInput);
      sendSuccess(res, { message: `${label} updated successfully`, data: item });
    }),

    remove: asyncHandler(async (req, res) => {
      await service.remove(req, getAuthUser(req), String(req.params.id));
      sendSuccess(res, { message: `${label} deleted successfully` });
    }),
  };
}

export type TaxonomyController = ReturnType<typeof createTaxonomyController>;