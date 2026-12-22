import { getAuthUser } from "../../middlewares/auth";
import { sendCreated, sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as postService from "./blog-posts.service";
import type { CreatePostInput, ListPostsQuery, UpdatePostInput } from "./blog-posts.validation";

export const list = asyncHandler(async (req, res) => {
  const query = req.query as unknown as ListPostsQuery;
  const { items, total } = await postService.listPosts(query);
  sendSuccess(res, { data: items, meta: { page: query.page, limit: query.limit, total } });
});

export const getOne = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await postService.getPost(String(req.params.id)) });
});

export const create = asyncHandler(async (req, res) => {
  const post = await postService.createPost(req, getAuthUser(req), req.body as CreatePostInput);
  sendCreated(res, { message: "Post created successfully", data: post });
});

export const update = asyncHandler(async (req, res) => {
  const post = await postService.updatePost(req, getAuthUser(req), String(req.params.id), req.body as UpdatePostInput);
  sendSuccess(res, { message: "Post updated successfully", data: post });
});

export const remove = asyncHandler(async (req, res) => {
  await postService.deletePost(req, getAuthUser(req), String(req.params.id));
  sendSuccess(res, { message: "Post deleted successfully" });
});

// import { sendCreated, sendSuccess } from "../../utils/api-response";
// import { asyncHandler } from "../../utils/async-handler";
// import * as postService from "./blog-posts.service";
// import type { CreateBlogPostInput, ListBlogPostsQuery, UpdateBlogPostInput } from "./blog-posts.validation";

// export const list = asyncHandler(async (req, res) => {
//   const { items, meta } = await postService.listPosts(req.query as unknown as ListBlogPostsQuery);
//   sendSuccess(res, { data: items, meta });
// });

// export const getOne = asyncHandler(async (req, res) => {
//   sendSuccess(res, { data: await postService.getPost(req.params.id as string) });
// });

// export const create = asyncHandler(async (req, res) => {
//   const post = await postService.createPost(req, req.body as CreateBlogPostInput);
//   sendCreated(res, { message: "Post created", data: post });
// });

// export const update = asyncHandler(async (req, res) => {
//   const post = await postService.updatePost(req, req.params.id as string, req.body as UpdateBlogPostInput);
//   sendSuccess(res, { message: "Post updated", data: post });
// });

// export const remove = asyncHandler(async (req, res) => {
//   await postService.deletePost(req, req.params.id as string);
//   sendSuccess(res, { message: "Post deleted" });
// });