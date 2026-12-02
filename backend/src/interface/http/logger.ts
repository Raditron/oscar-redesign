/**
 * Where the backend reports problems that no caller is told about in detail, such as the cause of a 500. Declared
 * here, beside the error handler, its main user; the one other is MongoPhotoStore, for a photo file it couldn't
 * remove, which takes it as a shape of its own (ErrorLog), since infrastructure never imports this layer. `console`
 * already fits this shape, and tests pass a silent one.
 */
export interface Logger {
  error(message: string, error: unknown): void;
}
