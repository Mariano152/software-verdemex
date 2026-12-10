import multer from 'multer';

const storage = multer.memoryStorage();

export const MAX_IMAGE_SIZE_MB = 5;

const fileFilter = (req, file, cb) => {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(Object.assign(new Error('Solo se permiten imágenes JPEG, PNG, GIF o WebP.'), { isUploadValidationError: true }), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_SIZE_MB * 1024 * 1024,
    files: 1
  }
});

const parseImages = upload.fields([
  { name: 'imagen', maxCount: 1 }
]);

// Anota el límite en el error para que el errorHandler muestre "máximo de 5 MB".
export const driverUploadMiddleware = (req, res, next) => {
  parseImages(req, res, (err) => {
    if (err) {
      err.maxFileSizeMb = MAX_IMAGE_SIZE_MB;
      return next(err);
    }
    next();
  });
};

export default driverUploadMiddleware;
