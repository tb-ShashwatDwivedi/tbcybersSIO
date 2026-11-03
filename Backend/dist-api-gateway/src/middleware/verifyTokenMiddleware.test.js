jest.mock("../utils/logger", () => ({
  debug: jest.fn(),
  error: jest.fn(),
}));

jest.mock("../services/userSessionValidation", () => ({
  isAccessTokenSessionValid: jest.fn(),
  touchUserSession: jest.fn(),
}));

jest.mock("../utils/authCookies", () => ({
  getAccessTokenFromReq: jest.fn(() => null),
}));

const { getAccessTokenFromReq } = require("../utils/authCookies");


jest.mock("jsonwebtoken", () => ({
  verify: jest.fn(),
}));

const jwt = require("jsonwebtoken");
const {
  isAccessTokenSessionValid,
  touchUserSession,
} = require("../services/userSessionValidation");
const { verifyToken } = require("./verifyTokenMiddleware");

const buildReq = (token = "access-token") => ({
  headers: { authorization: `Bearer ${token}` },
  query: {},
});

const buildRes = () => {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
};

describe("verifyToken middleware", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("allows a valid access token", async () => {
    const decoded = {
      user_id: "6a1638d9-4152-47b4-97b3-c9ceafa089e5",
      session_id: "6628c25c-7ac2-4d7c-8966-8192ea86e8e4",
      jwt_id: "5fbd8ff1-58bc-41bb-83c8-d6871ab35104",
      roles: ["admin"],
      groups: [],
    };
    jwt.verify.mockReturnValue(decoded);
    isAccessTokenSessionValid.mockResolvedValue(true);
    touchUserSession.mockResolvedValue();

    const req = buildReq();
    const res = buildRes();
    const next = jest.fn();

    await verifyToken(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user.userId).toBe(decoded.user_id);
    expect(req.user.roles).toEqual(
      expect.arrayContaining(["admin", "cybersio-admin", "tbsiemadmin"]),
    );
    expect(isAccessTokenSessionValid).toHaveBeenCalledWith(
      decoded.user_id,
      decoded.session_id,
      decoded.jwt_id,
      "local",
    );
    expect(req.accessToken).toBe("access-token");
  });

  it("sets Authorization from HttpOnly cookie when header is absent", async () => {
    const decoded = {
      user_id: "6a1638d9-4152-47b4-97b3-c9ceafa089e5",
      session_id: "6628c25c-7ac2-4d7c-8966-8192ea86e8e4",
      jwt_id: "5fbd8ff1-58bc-41bb-83c8-d6871ab35104",
      roles: ["admin"],
      groups: [],
    };
    jwt.verify.mockReturnValue(decoded);
    isAccessTokenSessionValid.mockResolvedValue(true);
    touchUserSession.mockResolvedValue();
    getAccessTokenFromReq.mockReturnValue("cookie-access-token");

    const req = { headers: {}, query: {} };
    const res = buildRes();
    const next = jest.fn();

    await verifyToken(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.accessToken).toBe("cookie-access-token");
    expect(req.headers.authorization).toBe("Bearer cookie-access-token");
  });

  it("accepts expired signed token when session is still active", async () => {
    const decoded = {
      user_id: "6a1638d9-4152-47b4-97b3-c9ceafa089e5",
      session_id: "6628c25c-7ac2-4d7c-8966-8192ea86e8e4",
      jwt_id: "5fbd8ff1-58bc-41bb-83c8-d6871ab35104",
      roles: ["cybersio-admin"],
      groups: [],
      account_type: "sso",
      auth_provider: "keycloak",
    };
    const expired = new Error("jwt expired");
    expired.name = "TokenExpiredError";
    jwt.verify
      .mockImplementationOnce(() => {
        throw expired;
      })
      .mockImplementationOnce(() => decoded);
    isAccessTokenSessionValid.mockResolvedValue(true);
    touchUserSession.mockResolvedValue();

    const req = buildReq();
    const res = buildRes();
    const next = jest.fn();

    await verifyToken(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(jwt.verify).toHaveBeenNthCalledWith(2, "access-token", "supersecretkey", {
      ignoreExpiration: true,
    });
    expect(req.user.accountType).toBe("sso");
    expect(req.user.roles).toEqual(
      expect.arrayContaining(["cybersio-admin", "admin", "tbsiemadmin"]),
    );
  });

  it("skips gateway checks when bypass is true", async () => {
    jwt.verify.mockReturnValue({
      bypass: true,
      jti: "8eefc07f-a021-4be1-8078-79a0d5ce00de",
    });

    const req = buildReq();
    const res = buildRes();
    const next = jest.fn();

    await verifyToken(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(isAccessTokenSessionValid).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
  });

  it("rejects expired token when active session no longer exists", async () => {
    const decoded = {
      user_id: "6a1638d9-4152-47b4-97b3-c9ceafa089e5",
      session_id: "6628c25c-7ac2-4d7c-8966-8192ea86e8e4",
      jwt_id: "5fbd8ff1-58bc-41bb-83c8-d6871ab35104",
    };
    const expired = new Error("jwt expired");
    expired.name = "TokenExpiredError";
    jwt.verify
      .mockImplementationOnce(() => {
        throw expired;
      })
      .mockImplementationOnce(() => decoded);
    isAccessTokenSessionValid.mockResolvedValue(false);

    const req = buildReq();
    const res = buildRes();
    const next = jest.fn();

    await verifyToken(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: "TOKEN_EXPIRED" }),
    );
  });
});
