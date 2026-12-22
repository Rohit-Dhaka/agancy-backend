import { getAuthUser } from "../../middlewares/auth";
import { sendCreated, sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as authorService from "./blog-authors.service";
import type { CreateAuthorInput, ListAuthorsQuery, UpdateAuthorInput } from "./blog-authors.validation";

export const list = asyncHandler(async (req, res) => {
  const query = req.query as unknown as ListAuthorsQuery;
  const { items, total } = await authorService.listAuthors(query);
  sendSuccess(res, { data: items, meta: { page: query.page, limit: query.limit, total } });
});

export const getOne = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await authorService.getAuthor(String(req.params.id)) });
});

export const create = asyncHandler(async (req, res) => {
  const author = await authorService.createAuthor(req, getAuthUser(req), req.body as CreateAuthorInput);
  sendCreated(res, { message: "Author created successfully", data: author });
});

export const update = asyncHandler(async (req, res) => {
  const author = await authorService.updateAuthor(req, getAuthUser(req), String(req.params.id), req.body as UpdateAuthorInput);
  sendSuccess(res, { message: "Author updated successfully", data: author });
});

export const remove = asyncHandler(async (req, res) => {
  await authorService.deleteAuthor(req, getAuthUser(req), String(req.params.id));
  sendSuccess(res, { message: "Author deleted successfully" });
});


// import { sendCreated, sendSuccess } from "../../utils/api-response";
// import { asyncHandler } from "../../utils/async-handler";
// import * as authorService from "./blog-authors.service";
// import type {
//   CreateBlogAuthorInput,
//   ListBlogAuthorsQuery,
//   UpdateBlogAuthorInput,
// } from "./blog-authors.validation";

// export const list = asyncHandler(async (req, res) => {
//   const { items, meta } = await authorService.listAuthors(req.query as unknown as ListBlogAuthorsQuery);
//   sendSuccess(res, { data: items, meta });
// });

// export const getOne = asyncHandler(async (req, res) => {
//   sendSuccess(res, { data: await authorService.getAuthor(req.params.id as string) });
// });

// export const create = asyncHandler(async (req, res) => {
//   const author = await authorService.createAuthor(req, req.body as CreateBlogAuthorInput);
//   sendCreated(res, { message: "Author created", data: author });
// });

// export const update = asyncHandler(async (req, res) => {
//   const author = await authorService.updateAuthor(req, req.params.id as string, req.body as UpdateBlogAuthorInput);
//   sendSuccess(res, { message: "Author updated", data: author });
// });

// export const remove = asyncHandler(async (req, res) => {
//   await authorService.deleteAuthor(req, req.params.id as string);
//   sendSuccess(res, { message: "Author deleted" });
// });