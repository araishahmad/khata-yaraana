class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function notFound(req, res) {
  res.status(404).json({ success: false, error: `No API route for ${req.method} ${req.originalUrl}` });
}

// Express 5 forwards rejected promises from async handlers here.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, error: err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'Request body is not valid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, error: 'Request body is too large' });
  }
  if (err.name === 'CastError') {
    return res.status(404).json({ success: false, error: 'Not found' });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({ success: false, error: err.message });
  }
  if (err.code === 11000) {
    return res.status(409).json({ success: false, error: 'That record already exists' });
  }

  console.error(err);
  res.status(500).json({ success: false, error: 'Something went wrong on the server' });
}

module.exports = { HttpError, notFound, errorHandler };
