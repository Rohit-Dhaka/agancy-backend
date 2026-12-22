import { Router } from "express";
import { asyncHandler as h } from "../../utils/async-handler";
import { upload } from "../../middlewares/upload";
import { authenticate } from "../../middlewares/auth";
import { requireSuperAdmin } from "../../middlewares/permission";
import * as c from "./assets.controller";

export const adminAssetsRoutes = Router();

// Login is required, and only the Super Admin can use these routes for now
adminAssetsRoutes.use(authenticate, requireSuperAdmin);

// Announcement
adminAssetsRoutes.get("/announcement", h(c.getAnnouncementAdmin));
adminAssetsRoutes.put("/announcement", h(c.saveAnnouncement));

// Logo banner
const logoFiles = upload.fields([{ name: "logo", maxCount: 1 }, { name: "logoIcon", maxCount: 1 }]);
adminAssetsRoutes.get("/logos", h(c.listLogos));
adminAssetsRoutes.get("/logos/current", h(c.previewLogo)); // ?date=2026-10-25
adminAssetsRoutes.post("/logos", logoFiles, h(c.createLogo));
adminAssetsRoutes.put("/logos/:id", logoFiles, h(c.updateLogo));
adminAssetsRoutes.patch("/logos/:id/toggle", h(c.toggleLogo));
adminAssetsRoutes.delete("/logos/:id", h(c.deleteLogo));

// Site info
adminAssetsRoutes.get("/site-info", h(c.getSiteInfoAdmin));
adminAssetsRoutes.put("/site-info", upload.fields([{ name: "favicon", maxCount: 1 }]), h(c.saveSiteInfo));

// Newsletter
adminAssetsRoutes.get("/newsletter/subscribers", h(c.listSubscribers));
adminAssetsRoutes.get("/newsletter/export", h(c.exportSubscribers));
adminAssetsRoutes.patch("/newsletter/subscribers/:id", h(c.setSubscriberStatus));
adminAssetsRoutes.delete("/newsletter/subscribers/:id", h(c.deleteSubscriber));

// import { Router } from "express";
// import { asyncHandler as h } from "../../utils/async-handler";
// import { upload } from "../../middlewares/upload";
// import { requireAdmin } from "../../middlewares/auth"; // <-- apne auth middleware ka naam/path yahan match karo
// import { authenticate } from "../../middlewares/auth";
// import { requireSuperAdmin } from "../../middlewares/permission";
// import * as c from "./assets.controller";

// export const adminAssetsRoutes = Router();
// adminAssetsRoutes.use(requireAdmin);

// // Announcement
// adminAssetsRoutes.get("/announcement", h(c.getAnnouncementAdmin));
// adminAssetsRoutes.put("/announcement", h(c.saveAnnouncement));

// // Logo banner
// const logoFiles = upload.fields([{ name: "logo", maxCount: 1 }, { name: "logoIcon", maxCount: 1 }]);
// adminAssetsRoutes.get("/logos", h(c.listLogos));
// adminAssetsRoutes.get("/logos/current", h(c.previewLogo)); // ?date=2026-10-25
// adminAssetsRoutes.post("/logos", logoFiles, h(c.createLogo));
// adminAssetsRoutes.put("/logos/:id", logoFiles, h(c.updateLogo));
// adminAssetsRoutes.patch("/logos/:id/toggle", h(c.toggleLogo));
// adminAssetsRoutes.delete("/logos/:id", h(c.deleteLogo));

// // Site info
// adminAssetsRoutes.get("/site-info", h(c.getSiteInfoAdmin));
// adminAssetsRoutes.put("/site-info", upload.fields([{ name: "favicon", maxCount: 1 }]), h(c.saveSiteInfo));

// // Newsletter
// adminAssetsRoutes.get("/newsletter/subscribers", h(c.listSubscribers));
// adminAssetsRoutes.get("/newsletter/export", h(c.exportSubscribers));
// adminAssetsRoutes.patch("/newsletter/subscribers/:id", h(c.setSubscriberStatus));
// adminAssetsRoutes.delete("/newsletter/subscribers/:id", h(c.deleteSubscriber));
