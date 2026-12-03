export function requireRole(...allowedRoles) {
  return (request, response, next) => {
    if (!request.authUser) {
      return response.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "Sign-in is required." },
      });
    }

    if (!allowedRoles.includes(request.authUser.role)) {
      return response.status(403).json({
        error: { code: "FORBIDDEN", message: "You are not permitted to perform this action." },
      });
    }

    return next();
  };
}
