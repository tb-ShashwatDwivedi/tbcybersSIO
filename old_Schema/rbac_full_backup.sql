--
-- PostgreSQL database dump
--

\restrict ZYaQ5vUeVx1lxlp4YR3ZMqIUas9vfwepPggZWJdoA77UJ0OlDhOS0eFfRKyVtSn

-- Dumped from database version 12.22 (Ubuntu 12.22-1.pgdg22.04+1)
-- Dumped by pg_dump version 18.0 (Ubuntu 18.0-1.pgdg22.04+3)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: postgres
--

-- *not* creating schema, since initdb creates it


ALTER SCHEMA public OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: casbin_abac_rule; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.casbin_abac_rule (
    id integer NOT NULL,
    ptype character varying(255) NOT NULL,
    v0 character varying(255),
    v1 character varying(255),
    v2 character varying(255),
    v3 character varying(255),
    v4 character varying(255),
    v5 character varying(255),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.casbin_abac_rule OWNER TO postgres;

--
-- Name: casbin_abac_rule_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.casbin_abac_rule_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.casbin_abac_rule_id_seq OWNER TO postgres;

--
-- Name: casbin_abac_rule_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.casbin_abac_rule_id_seq OWNED BY public.casbin_abac_rule.id;


--
-- Name: casbin_rule; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.casbin_rule (
    id integer NOT NULL,
    ptype character varying(255) NOT NULL,
    v0 character varying(255),
    v1 character varying(255),
    v2 character varying(255),
    v3 character varying(255),
    v4 character varying(255),
    v5 character varying(255),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.casbin_rule OWNER TO postgres;

--
-- Name: casbin_rule_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.casbin_rule_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.casbin_rule_id_seq OWNER TO postgres;

--
-- Name: casbin_rule_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.casbin_rule_id_seq OWNED BY public.casbin_rule.id;


--
-- Name: external_user_role_mappings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.external_user_role_mappings (
    id integer NOT NULL,
    external_user_id character varying(512) NOT NULL,
    role_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.external_user_role_mappings OWNER TO postgres;

--
-- Name: external_user_role_mappings_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.external_user_role_mappings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.external_user_role_mappings_id_seq OWNER TO postgres;

--
-- Name: external_user_role_mappings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.external_user_role_mappings_id_seq OWNED BY public.external_user_role_mappings.id;


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.permissions (
    id integer NOT NULL,
    permission_name character varying(255) NOT NULL,
    description text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.permissions OWNER TO postgres;

--
-- Name: permissions_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.permissions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.permissions_id_seq OWNER TO postgres;

--
-- Name: permissions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.permissions_id_seq OWNED BY public.permissions.id;


--
-- Name: rbac_audit_log; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.rbac_audit_log (
    id integer NOT NULL,
    action character varying(100) NOT NULL,
    subject character varying(255),
    object character varying(255),
    details jsonb,
    performed_by character varying(255),
    performed_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    ip_address inet,
    user_agent text
);


ALTER TABLE public.rbac_audit_log OWNER TO postgres;

--
-- Name: rbac_audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.rbac_audit_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.rbac_audit_log_id_seq OWNER TO postgres;

--
-- Name: rbac_audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.rbac_audit_log_id_seq OWNED BY public.rbac_audit_log.id;


--
-- Name: rbac_roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.rbac_roles (
    id integer NOT NULL,
    role_name character varying(255) NOT NULL,
    product jsonb,
    status character varying(50) DEFAULT 'active'::character varying,
    description text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT roles_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying])::text[])))
);


ALTER TABLE public.rbac_roles OWNER TO postgres;

--
-- Name: role_perms_mappings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.role_perms_mappings (
    role_id integer NOT NULL,
    perm_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.role_perms_mappings OWNER TO postgres;

--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.roles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_id_seq OWNER TO postgres;

--
-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.roles_id_seq OWNED BY public.rbac_roles.id;


--
-- Name: sso_user_role_mappings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sso_user_role_mappings (
    id integer NOT NULL,
    sso_user_id character varying(512) NOT NULL,
    realm character varying(255) NOT NULL,
    keycloak_id character varying(255),
    username character varying(255),
    role_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.sso_user_role_mappings OWNER TO postgres;

--
-- Name: sso_user_role_mappings_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.sso_user_role_mappings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sso_user_role_mappings_id_seq OWNER TO postgres;

--
-- Name: sso_user_role_mappings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.sso_user_role_mappings_id_seq OWNED BY public.sso_user_role_mappings.id;


--
-- Name: casbin_abac_rule id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.casbin_abac_rule ALTER COLUMN id SET DEFAULT nextval('public.casbin_abac_rule_id_seq'::regclass);


--
-- Name: casbin_rule id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.casbin_rule ALTER COLUMN id SET DEFAULT nextval('public.casbin_rule_id_seq'::regclass);


--
-- Name: external_user_role_mappings id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.external_user_role_mappings ALTER COLUMN id SET DEFAULT nextval('public.external_user_role_mappings_id_seq'::regclass);


--
-- Name: permissions id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.permissions ALTER COLUMN id SET DEFAULT nextval('public.permissions_id_seq'::regclass);


--
-- Name: rbac_audit_log id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rbac_audit_log ALTER COLUMN id SET DEFAULT nextval('public.rbac_audit_log_id_seq'::regclass);


--
-- Name: rbac_roles id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rbac_roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);


--
-- Name: sso_user_role_mappings id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sso_user_role_mappings ALTER COLUMN id SET DEFAULT nextval('public.sso_user_role_mappings_id_seq'::regclass);


--
-- Data for Name: casbin_abac_rule; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.casbin_abac_rule (id, ptype, v0, v1, v2, v3, v4, v5, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: casbin_rule; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.casbin_rule (id, ptype, v0, v1, v2, v3, v4, v5, created_at, updated_at) FROM stdin;
3	g	tbsysloguser	tbsysloguser	\N	\N	\N	\N	2026-05-12 10:33:24.497436	2026-05-12 10:33:24.497436
4	g	tbsyslogadmin	tbsyslogadmin	\N	\N	\N	\N	2026-05-12 10:33:24.563394	2026-05-12 10:33:24.563394
5	p	user	/api/v1/profile	GET|POST|PUT	allow	\N	\N	2026-05-12 10:33:24.601339	2026-05-12 10:33:24.601339
6	p	user	/api/v1/dashboard	GET	allow	\N	\N	2026-05-12 10:33:24.650413	2026-05-12 10:33:24.650413
7	p	user	/tbsiem/*	GET	allow	\N	\N	2026-05-12 10:33:24.683324	2026-05-12 10:33:24.683324
8	p	user	/api/v1/tbsiem/*	GET	allow	\N	\N	2026-05-12 10:33:24.714886	2026-05-12 10:33:24.714886
9	p	user	/tbsiem/homeDashboard/*	GET	allow	\N	\N	2026-05-12 10:33:24.751607	2026-05-12 10:33:24.751607
10	p	user	/tbsiem/ESMV/*	GET	allow	\N	\N	2026-05-12 10:33:24.787627	2026-05-12 10:33:24.787627
11	p	user	/tbsiem/securityOperation/*	GET	allow	\N	\N	2026-05-12 10:33:24.830188	2026-05-12 10:33:24.830188
12	p	user	/tbsiem/cloudSecurity/*	GET	allow	\N	\N	2026-05-12 10:33:25.624959	2026-05-12 10:33:25.624959
13	p	user	/tbsiem/threatDetection/*	GET	allow	\N	\N	2026-05-12 10:33:25.663545	2026-05-12 10:33:25.663545
14	p	user	/tbsiem/inventory/*	GET	allow	\N	\N	2026-05-12 10:33:25.703485	2026-05-12 10:33:25.703485
15	p	user	/tbsiem/download/csv	GET	allow	\N	\N	2026-05-12 10:33:25.73736	2026-05-12 10:33:25.73736
16	p	user	/tbsiem/download/csv/history	GET	allow	\N	\N	2026-05-12 10:33:25.779928	2026-05-12 10:33:25.779928
17	p	user	/tbsiem/download/csv/history/*	GET	allow	\N	\N	2026-05-12 10:33:25.816572	2026-05-12 10:33:25.816572
18	p	admin	/tbsiem/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:25.854104	2026-05-12 10:33:25.854104
19	p	admin	/api/v1/tbsiem/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:25.890531	2026-05-12 10:33:25.890531
20	p	admin	/tbsiem/homeDashboard/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:25.928007	2026-05-12 10:33:25.928007
21	p	admin	/tbsiem/ESMV/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:25.967067	2026-05-12 10:33:25.967067
22	p	admin	/tbsiem/securityOperation/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.008673	2026-05-12 10:33:26.008673
23	p	admin	/tbsiem/cloudSecurity/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.044495	2026-05-12 10:33:26.044495
24	p	admin	/tbsiem/threatDetection/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.079647	2026-05-12 10:33:26.079647
25	p	admin	/tbsiem/inventory/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.120258	2026-05-12 10:33:26.120258
26	p	admin	/tbsiem/download/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.160567	2026-05-12 10:33:26.160567
27	p	user	/syslog/*	GET	allow	\N	\N	2026-05-12 10:33:26.197916	2026-05-12 10:33:26.197916
28	p	user	/api/v1/syslog/*	GET	allow	\N	\N	2026-05-12 10:33:26.234408	2026-05-12 10:33:26.234408
29	p	admin	/syslog/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.267532	2026-05-12 10:33:26.267532
30	p	admin	/api/v1/syslog/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.301591	2026-05-12 10:33:26.301591
31	p	tbsysloguser	/syslog/*	GET	allow	\N	\N	2026-05-12 10:33:26.332313	2026-05-12 10:33:26.332313
32	p	tbsysloguser	/api/v1/syslog/*	GET	allow	\N	\N	2026-05-12 10:33:26.364125	2026-05-12 10:33:26.364125
33	p	tbsyslogadmin	/syslog/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.39691	2026-05-12 10:33:26.39691
34	p	tbsyslogadmin	/api/v1/syslog/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.433432	2026-05-12 10:33:26.433432
35	p	user	/tbueba/*	GET	allow	\N	\N	2026-05-12 10:33:26.473343	2026-05-12 10:33:26.473343
36	p	user	/api/v1/tbueba/*	GET	allow	\N	\N	2026-05-12 10:33:26.504735	2026-05-12 10:33:26.504735
37	p	admin	/tbueba/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.536492	2026-05-12 10:33:26.536492
38	p	admin	/api/v1/tbueba/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:26.586247	2026-05-12 10:33:26.586247
41	g	tbsysloguser	tbsysloguser	\N	\N	\N	\N	2026-05-12 10:33:26.686348	2026-05-12 10:33:26.686348
42	g	tbsyslogadmin	tbsyslogadmin	\N	\N	\N	\N	2026-05-12 10:33:26.716254	2026-05-12 10:33:26.716254
43	p	user	/api/v1/profile	GET|POST|PUT	allow	\N	\N	2026-05-12 10:33:26.746533	2026-05-12 10:33:26.746533
44	p	user	/api/v1/dashboard	GET	allow	\N	\N	2026-05-12 10:33:26.779045	2026-05-12 10:33:26.779045
45	p	user	/tbsiem/*	GET	allow	\N	\N	2026-05-12 10:33:26.82085	2026-05-12 10:33:26.82085
46	p	user	/api/v1/tbsiem/*	GET	allow	\N	\N	2026-05-12 10:33:26.851139	2026-05-12 10:33:26.851139
47	p	user	/tbsiem/homeDashboard/*	GET	allow	\N	\N	2026-05-12 10:33:26.88012	2026-05-12 10:33:26.88012
48	p	user	/tbsiem/ESMV/*	GET	allow	\N	\N	2026-05-12 10:33:26.917109	2026-05-12 10:33:26.917109
49	p	user	/tbsiem/securityOperation/*	GET	allow	\N	\N	2026-05-12 10:33:26.94576	2026-05-12 10:33:26.94576
50	p	user	/tbsiem/cloudSecurity/*	GET	allow	\N	\N	2026-05-12 10:33:26.973652	2026-05-12 10:33:26.973652
51	p	user	/tbsiem/threatDetection/*	GET	allow	\N	\N	2026-05-12 10:33:27.000785	2026-05-12 10:33:27.000785
52	p	user	/tbsiem/inventory/*	GET	allow	\N	\N	2026-05-12 10:33:27.03091	2026-05-12 10:33:27.03091
53	p	user	/tbsiem/download/csv	GET	allow	\N	\N	2026-05-12 10:33:27.060247	2026-05-12 10:33:27.060247
54	p	user	/tbsiem/download/csv/history	GET	allow	\N	\N	2026-05-12 10:33:27.088927	2026-05-12 10:33:27.088927
55	p	user	/tbsiem/download/csv/history/*	GET	allow	\N	\N	2026-05-12 10:33:27.117423	2026-05-12 10:33:27.117423
56	p	admin	/tbsiem/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.145269	2026-05-12 10:33:27.145269
57	p	admin	/api/v1/tbsiem/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.173598	2026-05-12 10:33:27.173598
58	p	admin	/tbsiem/homeDashboard/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.197883	2026-05-12 10:33:27.197883
59	p	admin	/tbsiem/ESMV/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.223587	2026-05-12 10:33:27.223587
60	p	admin	/tbsiem/securityOperation/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.254653	2026-05-12 10:33:27.254653
61	p	admin	/tbsiem/cloudSecurity/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.285917	2026-05-12 10:33:27.285917
62	p	admin	/tbsiem/threatDetection/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.317559	2026-05-12 10:33:27.317559
63	p	admin	/tbsiem/inventory/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.346504	2026-05-12 10:33:27.346504
64	p	admin	/tbsiem/download/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.37859	2026-05-12 10:33:27.37859
65	p	user	/syslog/*	GET	allow	\N	\N	2026-05-12 10:33:27.409904	2026-05-12 10:33:27.409904
66	p	user	/api/v1/syslog/*	GET	allow	\N	\N	2026-05-12 10:33:27.443292	2026-05-12 10:33:27.443292
67	p	admin	/syslog/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.471349	2026-05-12 10:33:27.471349
68	p	admin	/api/v1/syslog/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.505261	2026-05-12 10:33:27.505261
69	p	tbsysloguser	/syslog/*	GET	allow	\N	\N	2026-05-12 10:33:27.536218	2026-05-12 10:33:27.536218
70	p	tbsysloguser	/api/v1/syslog/*	GET	allow	\N	\N	2026-05-12 10:33:27.565967	2026-05-12 10:33:27.565967
71	p	tbsyslogadmin	/syslog/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.596536	2026-05-12 10:33:27.596536
72	p	tbsyslogadmin	/api/v1/syslog/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.630075	2026-05-12 10:33:27.630075
73	p	user	/tbueba/*	GET	allow	\N	\N	2026-05-12 10:33:27.664635	2026-05-12 10:33:27.664635
74	p	user	/api/v1/tbueba/*	GET	allow	\N	\N	2026-05-12 10:33:27.698492	2026-05-12 10:33:27.698492
75	p	admin	/tbueba/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.734109	2026-05-12 10:33:27.734109
76	p	admin	/api/v1/tbueba/*	GET|POST|PUT|PATCH|DELETE	allow	\N	\N	2026-05-12 10:33:27.767617	2026-05-12 10:33:27.767617
77	g	user123	admin	\N	\N	\N	\N	2026-05-27 10:37:39.634358	2026-05-27 10:37:39.634358
78	g	1	admin	\N	\N	\N	\N	2026-05-27 10:37:52.418175	2026-05-27 10:37:52.418175
81	g	tbiam-admin	tbiam-admin	\N	\N	\N	\N	2026-06-25 10:38:48.908159	2026-06-25 10:38:48.908159
82	g	tbiam-admin	admin	\N	\N	\N	\N	2026-06-25 10:38:48.967613	2026-06-25 10:38:48.967613
\.


--
-- Data for Name: external_user_role_mappings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.external_user_role_mappings (id, external_user_id, role_id, created_at) FROM stdin;
603	Administrator	124	2026-07-11 05:19:00.968353
608	arpita.rai	124	2026-07-11 05:19:02.223267
613	shashi.shahi	124	2026-07-11 05:19:02.774824
618	abhishek.shrivastav	124	2026-07-11 05:19:03.446882
1	auth0|abc123	1	2026-05-14 09:13:07.740551
3	abc123	2	2026-05-14 09:58:39.83008
4	prashant1	2	2026-05-14 12:30:43.777326
623	anmol.jindal	124	2026-07-11 05:19:03.983557
628	bobby.marandi	124	2026-07-11 05:19:04.42536
633	manish.mathuria	124	2026-07-11 05:19:04.925983
638	rahul.sharma	124	2026-07-11 05:19:05.416112
6	prashant11	6	2026-05-14 12:40:34.831348
64	userprashant	52	2026-05-29 09:27:59.92293
7	prashant123	8	2026-05-14 13:01:49.926734
12	jigar.singh	5	2026-05-15 15:06:12.014274
13	nacadmin	9	2026-05-15 15:08:22.518988
66	prashant.kumar	9	2026-05-29 10:10:16.238586
10	soaroperator	10	2026-05-15 10:35:05.855229
14	poll	13	2026-05-19 12:14:09.605552
67	sai.krishna	61	2026-05-29 12:01:14.59819
68	devendra.singh	9	2026-05-30 05:14:58.044535
11	soaruseroperator	11	2026-05-15 10:55:46.837035
141	devendra.singh	123	2026-06-26 09:40:02.010719
69	useruser	9	2026-06-02 04:39:30.14904
70	monika.indore	9	2026-06-02 11:38:24.321787
27	barbie1	9	2026-05-23 06:08:08.138452
28	abhimanyua	9	2026-05-25 05:31:01.681871
30	prashant1	9	2026-05-26 06:57:02.88331
72	shashwat.dwivedi	9	2026-06-03 12:39:45.861359
33	devendar	9	2026-05-27 11:00:33.939471
74	ashish2	9	2026-06-04 10:47:49.836153
35	test03	9	2026-05-27 11:25:39.34964
36	test04	9	2026-05-27 11:27:15.371628
39	test07	9	2026-05-27 12:02:47.163918
75	him1	9	2026-06-09 06:41:43.981925
76	him2	2	2026-06-09 06:42:10.988822
43	arpit	9	2026-05-27 12:52:09.369942
44	daman.singh	9	2026-05-27 13:20:38.076711
42	pawan	11	2026-05-27 12:26:02.789772
38	test06	9	2026-05-27 11:32:44.762273
77	him4	9	2026-06-09 06:50:50.25575
37	test05	9	2026-05-27 11:30:10.233937
78	him6	9	2026-06-09 09:00:07.016608
82	him11	52	2026-06-09 09:40:15.922844
83	him12	52	2026-06-09 09:45:39.284726
48	abc	9	2026-05-27 14:38:28.409586
80	him8	9	2026-06-09 09:36:16.261953
49	p1	5	2026-05-27 14:43:21.334888
84	him15	11	2026-06-09 09:49:32.334327
85	him16	9	2026-06-09 09:50:11.664383
52	aradhya	9	2026-05-27 15:02:10.81384
47	prashant3	11	2026-05-27 14:11:07.233561
90	test02	52	2026-06-10 06:50:37.137389
55	parivartan	9	2026-05-28 05:34:39.570956
91	him12	9	2026-06-10 06:52:43.459339
92	test08	52	2026-06-10 07:05:15.276985
56	user1	9	2026-05-28 05:35:16.602254
95	test01	9	2026-06-10 07:18:45.583123
96	sai1	52	2026-06-10 09:06:07.816767
58	poll	9	2026-05-28 11:09:06.441911
97	sai2	9	2026-06-10 09:08:06.837039
98	monika	9	2026-06-10 11:03:18.557724
99	prashant123	123	2026-06-11 09:26:47.521771
100	him222	123	2026-06-11 13:50:31.217565
101	chandra	123	2026-06-12 09:28:18.537243
102	chandra1	169	2026-06-12 09:33:50.933754
104	ashish	123	2026-06-12 09:41:13.724318
105	him1	123	2026-06-12 09:41:33.146549
106	chandra3	171	2026-06-12 09:49:12.016974
107	barbie	123	2026-06-12 11:37:12.119844
108	testing	123	2026-06-12 11:42:42.995368
109	monika.indore	123	2026-06-13 06:27:54.883736
110	monika	123	2026-06-15 05:15:31.781677
111	ashish	9	2026-06-16 05:31:28.265161
112	dev1	123	2026-06-16 09:50:48.743228
113	test12	13	2026-06-16 10:22:45.133351
115	test123	13	2026-06-16 10:30:53.403641
116	himanshu	13	2026-06-16 10:47:59.357126
117	ashish11	123	2026-06-23 05:31:08.714234
118	Ramesh	123	2026-06-23 06:10:47.002348
119	monika	52	2026-06-23 06:12:04.474219
120	Ramesh1	123	2026-06-23 08:41:05.221262
121	prashant_totp	123	2026-06-23 10:14:25.830466
122	monu	123	2026-06-23 11:24:30.742821
123	ccc	123	2026-06-23 11:25:31.188001
124	kkk	123	2026-06-23 11:27:49.713878
126	mmm	123	2026-06-23 12:18:12.914412
127	cs3	123	2026-06-24 04:37:44.28645
128	ueba	123	2026-06-24 04:51:03.758136
130	totp	13	2026-06-24 05:28:13.100077
131	faa	123	2026-06-24 08:52:27.486803
132	cyber	13	2026-06-24 09:48:02.73196
133	prashant.kumar	123	2026-06-24 10:08:01.92522
134	bugtest	123	2026-06-24 12:46:06.2907
135	test	13	2026-06-24 13:24:01.064305
137	himanshu3	123	2026-06-25 08:49:47.823145
138	arpita	123	2026-06-25 08:56:06.845219
94	test01	123	2026-06-10 07:18:12.377628
139	syslog	123	2026-06-26 05:39:38.755909
140	vinay	123	2026-06-26 06:16:25.8625
143	aaa	123	2026-06-26 09:50:53.87063
144	pune	123	2026-06-26 12:22:30.129504
146	pune1	52	2026-06-26 12:57:37.989721
147	billy	13	2026-06-27 04:48:15.2297
148	aradhya.katiyar	123	2026-06-27 05:06:11.962739
155	shashwat.dwivedi	123	2026-06-27 07:17:42.652472
156	jyoti	123	2026-06-27 08:11:22.678325
157	jyoti	9	2026-06-27 08:15:21.453322
162	guacuser	13	2026-06-29 06:35:05.883534
163	userrole	124	2026-06-29 06:55:03.562338
164	aiya	13	2026-06-29 07:15:11.969884
165	liya	13	2026-06-29 07:17:37.141505
166	deployer	255	2026-06-29 07:30:58.017206
167	approver	256	2026-06-29 07:31:31.378905
168	jyoti	256	2026-06-29 08:36:47.259372
169	jyoti	52	2026-06-29 08:36:47.301036
170	jyoti	169	2026-06-29 08:36:47.335233
171	jyoti	255	2026-06-29 08:36:47.353506
172	jyoti	156	2026-06-29 08:36:47.373594
173	jyoti	171	2026-06-29 08:36:47.387397
174	jyoti	7	2026-06-29 08:36:47.412295
176	ashish.sharma	123	2026-06-30 05:11:00.858526
177	ashish.sharma	52	2026-06-30 05:11:00.948317
178	utkarsh	123	2026-06-30 05:16:31.436005
179	saurabh	123	2026-06-30 06:18:31.621308
180	gautam.kumar	123	2026-06-30 09:39:42.869656
181	gautam.kumar	52	2026-06-30 09:39:42.884343
182	gautam	123	2026-06-30 09:42:17.78615
183	gautam	52	2026-06-30 09:42:17.800472
184	test_user2	123	2026-07-01 09:49:16.905656
185	test2	123	2026-07-01 09:49:51.459617
186	air	123	2026-07-03 05:06:31.183068
187	divyanshu	123	2026-07-03 05:20:46.521799
189	!@#$%	52	2026-07-06 06:05:14.910681
190	systemuser	123	2026-07-07 04:47:33.368781
191	barbie1	123	2026-07-07 07:21:12.682805
192	gautam11	123	2026-07-07 11:04:25.026281
193	himanshu.verma	9	2026-07-08 12:45:53.262514
195	jaggu	123	2026-07-09 09:48:54.751205
196	jaggu	9	2026-07-09 09:48:54.768443
604	arvind.kumar	124	2026-07-11 05:19:01.088784
609	gaurav.verma	124	2026-07-11 05:19:02.329933
614	shubham.kumar	124	2026-07-11 05:19:02.869051
619	abhishek.verma	124	2026-07-11 05:19:03.537086
624	anshul.kumar	124	2026-07-11 05:19:04.066879
629	deeksha.dhingra	124	2026-07-11 05:19:04.530836
634	nipun.singh	124	2026-07-11 05:19:05.038453
639	sachin.chauhan	124	2026-07-11 05:19:05.502288
643	demouser	13	2026-07-13 06:57:17.623374
647	himanshu.verma	123	2026-07-15 07:05:43.969444
651	sync-test	123	2026-07-20 12:30:13.744234
655	tushar.verma	124	2026-07-20 12:55:05.458026
659	soctools	124	2026-07-20 12:55:06.611375
663	abhimanyu.kumar	124	2026-07-20 12:55:07.66912
667	saurabh.agarwal	124	2026-07-20 12:58:02.223006
671	devendra.01	124	2026-07-20 12:58:03.260726
675	kunal.raj	124	2026-07-20 12:58:04.314123
679	deepanshu.bhardwaj	124	2026-07-20 12:58:05.347254
683	abhinav.pandey	124	2026-07-20 12:58:06.393139
687	aryan.chaudhary	124	2026-07-20 12:58:07.383777
691	divyanshu.tripathi	124	2026-07-20 12:58:08.40452
695	peeyush.sharma	124	2026-07-20 12:58:09.394746
700	pamadmin	13	2026-07-29 06:48:28.391863
704	chanduji	124	2026-08-04 06:28:02.669097
708	cs_read	171	2026-08-05 08:49:52.610562
722	shivam.test	124	2026-08-27 06:28:03.168388
726	ansh.dwivedi	124	2026-09-01 06:28:02.439503
605	jay.veer	124	2026-07-11 05:19:01.629431
610	harshit.kumar	124	2026-07-11 05:19:02.432841
615	utkarsh.daniel	124	2026-07-11 05:19:02.955851
620	akriti.marwah	124	2026-07-11 05:19:03.710901
625	arpita.singh	124	2026-07-11 05:19:04.149372
630	deepak.pathak	124	2026-07-11 05:19:04.634958
635	nitesh.singh	124	2026-07-11 05:19:05.132696
640	sahil.saini	124	2026-07-11 05:19:05.590027
644	himanshu	123	2026-07-14 05:51:11.038332
648	radhe.kr	124	2026-07-17 06:28:02.427341
652	swati.singh	124	2026-07-20 12:55:04.646367
656	vanshika.chanana	124	2026-07-20 12:55:05.738035
660	domainadmin	124	2026-07-20 12:55:06.891767
664	tbnac	124	2026-07-20 12:55:08.058615
668	chandra.shekhar	124	2026-07-20 12:58:02.487842
672	vinay.kumar	124	2026-07-20 12:58:03.502778
676	anshul.saini	124	2026-07-20 12:58:04.566169
680	vedant.gupta	124	2026-07-20 12:58:05.617867
684	gourav.thakur	124	2026-07-20 12:58:06.630449
688	Domain User	124	2026-07-20 12:58:07.631343
692	rohit.kumar	124	2026-07-20 12:58:08.655124
696	happy	123	2026-07-23 08:45:56.544889
701	Ashutosh_testuser1	124	2026-07-30 06:28:03.79235
707	human	52	2026-08-04 12:09:48.405339
723	bugtest	13	2026-08-31 06:21:29.580365
598	kaka	124	2026-07-10 09:21:03.331863
606	saurabh.singh	124	2026-07-11 05:19:01.738038
611	samarth.shakya	124	2026-07-11 05:19:02.533385
616	uttam.01	124	2026-07-11 05:19:03.237515
621	aman.kukreja	124	2026-07-11 05:19:03.809792
626	arun.verma	124	2026-07-11 05:19:04.224061
631	devesh.rakheja	124	2026-07-11 05:19:04.731354
636	parv.soni	124	2026-07-11 05:19:05.226599
641	shirshak.khanduri	124	2026-07-11 05:19:05.680234
645	happy1	123	2026-07-14 06:18:22.100116
649	demo	13	2026-07-17 10:49:53.745725
653	tanishk.jaiswal	124	2026-07-20 12:55:04.897229
657	sankalp.garg	124	2026-07-20 12:55:05.991489
661	jyoti.kumari	124	2026-07-20 12:55:07.159403
665	amit.mathur	124	2026-07-20 12:55:08.463483
669	piyush.rai	124	2026-07-20 12:58:02.755467
673	kshitij.shakya	124	2026-07-20 12:58:03.745539
677	nishi.sharma	124	2026-07-20 12:58:04.818349
681	minal.gupta	124	2026-07-20 12:58:05.879374
685	adarsh.yadav	124	2026-07-20 12:58:06.877037
689	svc-keycloak	124	2026-07-20 12:58:07.891086
693	nishant.awasthi	124	2026-07-20 12:58:08.900952
697	csread	171	2026-07-27 05:48:15.610256
705	human	123	2026-08-04 12:09:48.373688
713	pa1m	123	2026-08-18 09:34:55.739514
724	devendar	123	2026-09-01 05:24:30.631121
607	anubhav.yadav	124	2026-07-11 05:19:01.977047
600	arvind.test	124	2026-07-10 09:52:02.140879
601	prashant.kumar	13	2026-07-10 10:02:04.897702
602	himanshu2	124	2026-07-10 13:45:50.055915
612	sanjana.kumari	124	2026-07-11 05:19:02.648198
617	abhishek.saraswat	124	2026-07-11 05:19:03.344936
622	amit.kumar	124	2026-07-11 05:19:03.899779
627	ashirvad.dubey	124	2026-07-11 05:19:04.325888
632	karan.deep	124	2026-07-11 05:19:04.828784
637	payal.dhiman	124	2026-07-11 05:19:05.321147
642	jane	13	2026-07-11 06:15:28.945635
646	gautam	13	2026-07-14 10:08:45.229542
650	anuj.yadav	124	2026-07-20 06:28:04.276514
654	tanmoy.chattopadhyay	124	2026-07-20 12:55:05.199368
658	soumyadeep.nandi	124	2026-07-20 12:55:06.359624
662	anubhav.verma	124	2026-07-20 12:55:07.410106
666	pawan.bisht	124	2026-07-20 12:58:01.768505
670	mayank.hooda	124	2026-07-20 12:58:03.013499
674	tushar.aggarwal	124	2026-07-20 12:58:04.068553
678	yash.sharma	124	2026-07-20 12:58:05.078164
682	ashutosh.singh	124	2026-07-20 12:58:06.14421
686	shrishti.01	124	2026-07-20 12:58:07.130549
690	shivam.mehrota	124	2026-07-20 12:58:08.153286
694	aman.singh	124	2026-07-20 12:58:09.148837
698	guacadmin	123	2026-07-29 06:34:46.588506
699	guacadmin	13	2026-07-29 06:34:46.603933
703	amit.tripathi	124	2026-08-03 06:28:01.928082
706	human	9	2026-08-04 12:09:48.405944
717	pa2m	123	2026-08-19 12:16:24.887655
721	akshit.thakur	124	2026-08-23 06:28:02.67786
725	devendar	52	2026-09-01 05:24:30.785645
\.


--
-- Data for Name: permissions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.permissions (id, permission_name, description, created_at, updated_at) FROM stdin;
1	cyb.admin	CyberSIO platform admin	2026-05-13 15:53:30.280806	2026-09-03 09:45:22.299177
395	cyb.manager	CyberSIO platform manager	2026-06-23 05:27:57.412308	2026-09-03 09:45:22.299177
2	cyb.user	CyberSIO platform user	2026-05-13 15:53:30.295533	2026-09-03 09:45:22.299177
319	tbiam.admin	TB IAM admin console (/iam)	2026-06-08 13:32:08.988679	2026-09-03 09:45:22.299177
320	tbiam.manager	TB IAM manager (/iamuser grant access)	2026-06-08 13:32:08.988679	2026-09-03 09:45:22.299177
321	tbiam.user	TB IAM end user (/iamuser)	2026-06-08 13:32:08.988679	2026-09-03 09:45:22.299177
400	deployer	Patch deployment capabilities	2026-06-23 05:27:57.412308	2026-09-03 09:45:22.299177
401	approver	Patch approval workflows	2026-06-23 05:27:57.412308	2026-09-03 09:45:22.299177
3	super_admin	cybersio super admin	2026-05-15 10:41:01.715765	2026-09-03 09:45:22.299177
\.


--
-- Data for Name: rbac_audit_log; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.rbac_audit_log (id, action, subject, object, details, performed_by, performed_at, ip_address, user_agent) FROM stdin;
1	ADD_POLICY	user	user	{"rule": ["user", "user"], "ptype": "g", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.371083	\N	\N
2	ADD_POLICY	admin	admin	{"rule": ["admin", "admin"], "ptype": "g", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.438499	\N	\N
3	ADD_POLICY	tbsysloguser	tbsysloguser	{"rule": ["tbsysloguser", "tbsysloguser"], "ptype": "g", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.502002	\N	\N
4	ADD_POLICY	tbsyslogadmin	tbsyslogadmin	{"rule": ["tbsyslogadmin", "tbsyslogadmin"], "ptype": "g", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.568455	\N	\N
5	ADD_POLICY	user	/api/v1/profile	{"rule": ["user", "/api/v1/profile", "GET|POST|PUT", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.606764	\N	\N
6	ADD_POLICY	user	/api/v1/dashboard	{"rule": ["user", "/api/v1/dashboard", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.654787	\N	\N
7	ADD_POLICY	user	/tbsiem/*	{"rule": ["user", "/tbsiem/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.687923	\N	\N
8	ADD_POLICY	user	/api/v1/tbsiem/*	{"rule": ["user", "/api/v1/tbsiem/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.721324	\N	\N
9	ADD_POLICY	user	/tbsiem/homeDashboard/*	{"rule": ["user", "/tbsiem/homeDashboard/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.756374	\N	\N
10	ADD_POLICY	user	/tbsiem/ESMV/*	{"rule": ["user", "/tbsiem/ESMV/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:24.792506	\N	\N
11	ADD_POLICY	user	/tbsiem/securityOperation/*	{"rule": ["user", "/tbsiem/securityOperation/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.591399	\N	\N
12	ADD_POLICY	user	/tbsiem/cloudSecurity/*	{"rule": ["user", "/tbsiem/cloudSecurity/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.631618	\N	\N
13	ADD_POLICY	user	/tbsiem/threatDetection/*	{"rule": ["user", "/tbsiem/threatDetection/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.674742	\N	\N
14	ADD_POLICY	user	/tbsiem/inventory/*	{"rule": ["user", "/tbsiem/inventory/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.706994	\N	\N
15	ADD_POLICY	user	/tbsiem/download/csv	{"rule": ["user", "/tbsiem/download/csv", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.746797	\N	\N
16	ADD_POLICY	user	/tbsiem/download/csv/history	{"rule": ["user", "/tbsiem/download/csv/history", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.785028	\N	\N
17	ADD_POLICY	user	/tbsiem/download/csv/history/*	{"rule": ["user", "/tbsiem/download/csv/history/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.82112	\N	\N
18	ADD_POLICY	admin	/tbsiem/*	{"rule": ["admin", "/tbsiem/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.85924	\N	\N
19	ADD_POLICY	admin	/api/v1/tbsiem/*	{"rule": ["admin", "/api/v1/tbsiem/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.895981	\N	\N
20	ADD_POLICY	admin	/tbsiem/homeDashboard/*	{"rule": ["admin", "/tbsiem/homeDashboard/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.932608	\N	\N
21	ADD_POLICY	admin	/tbsiem/ESMV/*	{"rule": ["admin", "/tbsiem/ESMV/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:25.973	\N	\N
22	ADD_POLICY	admin	/tbsiem/securityOperation/*	{"rule": ["admin", "/tbsiem/securityOperation/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.013394	\N	\N
23	ADD_POLICY	admin	/tbsiem/cloudSecurity/*	{"rule": ["admin", "/tbsiem/cloudSecurity/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.048847	\N	\N
24	ADD_POLICY	admin	/tbsiem/threatDetection/*	{"rule": ["admin", "/tbsiem/threatDetection/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.084751	\N	\N
25	ADD_POLICY	admin	/tbsiem/inventory/*	{"rule": ["admin", "/tbsiem/inventory/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.126172	\N	\N
26	ADD_POLICY	admin	/tbsiem/download/*	{"rule": ["admin", "/tbsiem/download/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.165101	\N	\N
27	ADD_POLICY	user	/syslog/*	{"rule": ["user", "/syslog/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.202697	\N	\N
28	ADD_POLICY	user	/api/v1/syslog/*	{"rule": ["user", "/api/v1/syslog/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.238146	\N	\N
29	ADD_POLICY	admin	/syslog/*	{"rule": ["admin", "/syslog/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.272328	\N	\N
30	ADD_POLICY	admin	/api/v1/syslog/*	{"rule": ["admin", "/api/v1/syslog/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.306724	\N	\N
31	ADD_POLICY	tbsysloguser	/syslog/*	{"rule": ["tbsysloguser", "/syslog/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.33611	\N	\N
32	ADD_POLICY	tbsysloguser	/api/v1/syslog/*	{"rule": ["tbsysloguser", "/api/v1/syslog/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.369105	\N	\N
33	ADD_POLICY	tbsyslogadmin	/syslog/*	{"rule": ["tbsyslogadmin", "/syslog/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.40111	\N	\N
34	ADD_POLICY	tbsyslogadmin	/api/v1/syslog/*	{"rule": ["tbsyslogadmin", "/api/v1/syslog/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.4397	\N	\N
35	ADD_POLICY	user	/tbueba/*	{"rule": ["user", "/tbueba/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.478123	\N	\N
36	ADD_POLICY	user	/api/v1/tbueba/*	{"rule": ["user", "/api/v1/tbueba/*", "GET", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.50897	\N	\N
37	ADD_POLICY	admin	/tbueba/*	{"rule": ["admin", "/tbueba/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.540661	\N	\N
38	ADD_POLICY	admin	/api/v1/tbueba/*	{"rule": ["admin", "/api/v1/tbueba/*", "GET|POST|PUT|PATCH|DELETE", "allow"], "ptype": "p", "table": "casbin_rule"}	\N	2026-05-12 10:33:26.591559	\N	\N
39	INITIALIZE_POLICIES	SYSTEM	SYSTEM	{"timestamp": "2026-05-12T10:33:27.828Z", "permissions": 34, "roleHierarchy": 4}	\N	2026-05-12 10:33:27.773337	\N	\N
40	ADD_ROLE	shashwat	\N	{"type": "role_creation", "success": true}	\N	2026-05-13 12:07:30.652655	\N	\N
41	ADD_ROLE	shahs-2	\N	{"type": "role_creation", "success": true}	\N	2026-05-13 12:41:21.780044	\N	\N
42	CREATE_CATALOG_PERMISSION	cyb.admin	1	{"type": "catalog_permission"}	\N	2026-05-13 15:53:30.291842	\N	\N
43	CREATE_CATALOG_PERMISSION	cyb.user	2	{"type": "catalog_permission"}	\N	2026-05-13 15:53:30.2987	\N	\N
44	REPLACE_ROLE_CATALOG_PERMS	shash-2	3	{"type": "role_perm_mapping", "permIds": [1, 2]}	\N	2026-05-13 16:04:26.788687	\N	\N
45	ADD_ROLE	shash-2	\N	{"type": "role_creation", "success": true}	\N	2026-05-13 16:04:26.794281	\N	\N
46	REPLACE_ROLE_CATALOG_PERMS	shash-3	4	{"type": "role_perm_mapping", "permIds": [1, 2]}	\N	2026-05-13 16:04:47.344892	\N	\N
47	ADD_ROLE	shash-3	\N	{"type": "role_creation", "success": true}	\N	2026-05-13 16:04:47.348873	\N	\N
48	REPLACE_ROLE_CATALOG_PERMS	shash-3	5	{"type": "role_perm_mapping", "permIds": [1, 2]}	\N	2026-05-13 16:05:44.704647	\N	\N
49	ADD_ROLE	shash-3	\N	{"type": "role_creation", "success": true}	\N	2026-05-13 16:05:44.708942	\N	\N
50	UPDATE_ROLE	shahs-2	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbpatch", "value": "tbpatch"}, {"label": "tbva", "value": "tbva"}], "description": "dkljfopdsjg"}, "catalogPermissionIdsSynced": false}	\N	2026-05-14 05:46:32.147919	\N	\N
51	REPLACE_ROLE_CATALOG_PERMS	tbsiemadmin	6	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-05-14 06:03:42.76656	\N	\N
52	ADD_ROLE	tbsiemadmin	\N	{"type": "role_creation", "success": true}	\N	2026-05-14 06:03:42.77193	\N	\N
53	REPLACE_ROLE_CATALOG_PERMS	tbsiemadmin	6	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-14 07:07:48.340264	\N	\N
54	UPDATE_ROLE	tbsiemadmin	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbsiem", "value": "tbsiem"}], "description": ""}, "catalogPermissionIds": [2], "catalogPermissionIdsSynced": true}	\N	2026-05-14 07:07:48.34507	\N	\N
55	REPLACE_ROLE_CATALOG_PERMS	tbsiemadmin	6	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-05-14 07:08:50.880359	\N	\N
56	UPDATE_ROLE	tbsiemadmin	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbsiem", "value": "tbsiem"}], "description": ""}, "catalogPermissionIds": [1], "catalogPermissionIdsSynced": true}	\N	2026-05-14 07:08:50.884326	\N	\N
57	REPLACE_ROLE_CATALOG_PERMS	shash-3	5	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-14 07:26:18.219735	\N	\N
58	UPDATE_ROLE	shash-3	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbsiem", "value": "tbsiem"}, {"label": "tbva", "value": "tbva"}], "description": "SOC analyst"}, "catalogPermissionIds": [2], "catalogPermissionIdsSynced": true}	\N	2026-05-14 07:26:18.223466	\N	\N
59	CREATE_EXTERNAL_USER_ROLE_MAP	auth0|abc123	1	{"type": "external_user_role_mapping", "roleId": 2}	\N	2026-05-14 09:13:07.751759	\N	\N
60	CREATE_EXTERNAL_USER_ROLE_MAP	auth0|abc123	2	{"type": "external_user_role_mapping", "roleId": 1}	\N	2026-05-14 09:15:02.919143	\N	\N
61	UPDATE_EXTERNAL_USER_ROLE_MAP	auth0|abc123	1	{"type": "external_user_role_mapping", "patch": {"role_id": 2, "external_user_id": "auth0|abc123"}}	\N	2026-05-14 09:27:44.437487	\N	\N
62	UPDATE_EXTERNAL_USER_ROLE_MAP	auth0|abc123	1	{"type": "external_user_role_mapping", "newRoleId": 1, "oldRoleId": 2, "byPathRole": true}	\N	2026-05-14 09:51:57.947569	\N	\N
63	CREATE_EXTERNAL_USER_ROLE_MAP	abc123	3	{"type": "external_user_role_mapping", "roleId": 2}	\N	2026-05-14 09:58:39.835296	\N	\N
64	REPLACE_ROLE_CATALOG_PERMS	role-test1	7	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-14 12:21:14.326796	\N	\N
65	ADD_ROLE	role-test1	\N	{"type": "role_creation", "success": true}	\N	2026-05-14 12:21:14.332703	\N	\N
66	REPLACE_ROLE_CATALOG_PERMS	role-test-2	8	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-05-14 12:21:31.132247	\N	\N
67	ADD_ROLE	role-test-2	\N	{"type": "role_creation", "success": true}	\N	2026-05-14 12:21:31.138516	\N	\N
68	CREATE_EXTERNAL_USER_ROLE_MAP	prashant1	4	{"type": "external_user_role_mapping", "roleId": 2}	\N	2026-05-14 12:30:43.782946	\N	\N
69	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant1	4	{"type": "external_user_role_mapping", "newRoleId": 2, "oldRoleId": 2, "byPathRole": true}	\N	2026-05-14 12:32:44.420818	\N	\N
70	CREATE_EXTERNAL_USER_ROLE_MAP	prashant11	6	{"type": "external_user_role_mapping", "roleId": 2}	\N	2026-05-14 12:40:34.837044	\N	\N
71	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant11	6	{"type": "external_user_role_mapping", "newRoleId": 6, "oldRoleId": 2, "byPathRole": true}	\N	2026-05-14 12:41:19.602331	\N	\N
72	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant11	6	{"type": "external_user_role_mapping", "newRoleId": 2, "oldRoleId": 6, "byPathRole": true}	\N	2026-05-14 12:42:13.700672	\N	\N
73	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant11	6	{"type": "external_user_role_mapping", "newRoleId": 6, "oldRoleId": 2, "byPathRole": true}	\N	2026-05-14 12:54:20.841577	\N	\N
74	CREATE_EXTERNAL_USER_ROLE_MAP	prashant123	7	{"type": "external_user_role_mapping", "roleId": 6}	\N	2026-05-14 13:01:49.931367	\N	\N
75	CREATE_EXTERNAL_USER_ROLE_MAP	ashish	8	{"type": "external_user_role_mapping", "roleId": 6}	\N	2026-05-15 06:21:51.674907	\N	\N
76	REPLACE_ROLE_CATALOG_PERMS	all_tool	9	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-05-15 06:22:45.327978	\N	\N
77	ADD_ROLE	all_tool	\N	{"type": "role_creation", "success": true}	\N	2026-05-15 06:22:45.332469	\N	\N
78	UPDATE_EXTERNAL_USER_ROLE_MAP	ashish	8	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 6, "byPathRole": true}	\N	2026-05-15 06:23:01.715484	\N	\N
79	REPLACE_ROLE_CATALOG_PERMS	soaradmin	10	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-05-15 10:32:36.153121	\N	\N
80	ADD_ROLE	soaradmin	\N	{"type": "role_creation", "success": true}	\N	2026-05-15 10:32:36.15708	\N	\N
81	CREATE_EXTERNAL_USER_ROLE_MAP	soaroperator	10	{"type": "external_user_role_mapping", "roleId": 10}	\N	2026-05-15 10:35:05.858957	\N	\N
82	CREATE_CATALOG_PERMISSION	super_admin	3	{"type": "catalog_permission"}	\N	2026-05-15 10:41:01.722063	\N	\N
83	REPLACE_ROLE_CATALOG_PERMS	soaruser	11	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-15 10:54:58.372503	\N	\N
84	ADD_ROLE	soaruser	\N	{"type": "role_creation", "success": true}	\N	2026-05-15 10:54:58.376457	\N	\N
85	CREATE_EXTERNAL_USER_ROLE_MAP	soaruseroperator	11	{"type": "external_user_role_mapping", "roleId": 11}	\N	2026-05-15 10:55:46.842025	\N	\N
86	REPLACE_ROLE_CATALOG_PERMS	role-test-2	8	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-15 10:58:51.789	\N	\N
87	UPDATE_ROLE	role-test-2	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbsoar", "value": "tbsoar"}], "description": "diojfqw09r09ru09we"}, "catalogPermissionIds": [2], "catalogPermissionIdsSynced": true}	\N	2026-05-15 10:58:51.792971	\N	\N
88	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant123	7	{"type": "external_user_role_mapping", "newRoleId": 8, "oldRoleId": 6, "byPathRole": true}	\N	2026-05-15 11:00:01.213335	\N	\N
89	CREATE_EXTERNAL_USER_ROLE_MAP	jigar.singh	12	{"type": "external_user_role_mapping", "roleId": "5"}	\N	2026-05-15 15:06:12.01974	\N	\N
90	CREATE_EXTERNAL_USER_ROLE_MAP	nacadmin	13	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-15 15:08:22.523801	\N	\N
91	UPDATE_EXTERNAL_USER_ROLE_MAP	soaroperator	10	{"type": "external_user_role_mapping", "newRoleId": 10, "oldRoleId": 10, "byPathRole": true}	\N	2026-05-18 10:02:10.723872	\N	\N
92	UPDATE_EXTERNAL_USER_ROLE_MAP	soaroperator	10	{"type": "external_user_role_mapping", "newRoleId": 10, "oldRoleId": 10, "byPathRole": true}	\N	2026-05-18 10:15:05.757719	\N	\N
93	UPDATE_EXTERNAL_USER_ROLE_MAP	soaruseroperator	11	{"type": "external_user_role_mapping", "newRoleId": 11, "oldRoleId": 11, "byPathRole": true}	\N	2026-05-18 10:22:39.324044	\N	\N
94	UPDATE_EXTERNAL_USER_ROLE_MAP	soaroperator	10	{"type": "external_user_role_mapping", "newRoleId": 10, "oldRoleId": 10, "byPathRole": true}	\N	2026-05-18 10:22:47.713857	\N	\N
95	ADD_ROLE	tbpam_default	\N	{"type": "role_creation", "success": true}	\N	2026-05-19 06:18:36.93845	\N	\N
96	CREATE_EXTERNAL_USER_ROLE_MAP	poll	14	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-05-19 12:14:09.611553	\N	\N
97	CREATE_EXTERNAL_USER_ROLE_MAP	poll	16	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-20 13:10:00.882505	\N	\N
98	UPDATE_EXTERNAL_USER_ROLE_MAP	soaruseroperator	11	{"type": "external_user_role_mapping", "newRoleId": 11, "oldRoleId": 11, "byPathRole": true}	\N	2026-05-20 13:10:19.690944	\N	\N
99	CREATE_EXTERNAL_USER_ROLE_MAP	vinay.kumar	17	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-22 06:27:40.677551	\N	\N
100	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	18	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-22 06:28:05.099397	\N	\N
101	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu	19	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-22 08:42:34.664842	\N	\N
102	CREATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	20	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-22 09:03:01.275033	\N	\N
103	CREATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	23	{"type": "external_user_role_mapping", "roleId": "6"}	\N	2026-05-22 09:15:49.013319	\N	\N
104	CREATE_EXTERNAL_USER_ROLE_MAP	monika.indore	24	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-22 09:16:29.154529	\N	\N
105	CREATE_EXTERNAL_USER_ROLE_MAP	barbie	25	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-22 13:01:19.827626	\N	\N
106	UPDATE_EXTERNAL_USER_ROLE_MAP	barbie	25	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-23 06:01:24.966844	\N	\N
107	CREATE_EXTERNAL_USER_ROLE_MAP	barbie1	27	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-23 06:08:08.141925	\N	\N
108	DELETE_EXTERNAL_USER_ROLE_MAP	barbie	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-23 07:55:39.677733	\N	\N
109	DELETE_EXTERNAL_USER_ROLE_MAP	himanshu	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-23 07:55:59.625115	\N	\N
110	CREATE_EXTERNAL_USER_ROLE_MAP	abhimanyua	28	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-25 05:31:01.685217	\N	\N
111	CREATE_EXTERNAL_USER_ROLE_MAP	xyz	29	{"type": "external_user_role_mapping", "roleId": 11}	\N	2026-05-26 05:54:50.280729	\N	\N
112	CREATE_EXTERNAL_USER_ROLE_MAP	prashant1	30	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-26 06:57:02.888781	\N	\N
113	CREATE_EXTERNAL_USER_ROLE_MAP	raju	31	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 04:49:01.110575	\N	\N
114	CREATE_EXTERNAL_USER_ROLE_MAP	sajad	32	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 10:36:15.474465	\N	\N
115	ADD_POLICY	user123	admin	{"rule": ["user123", "admin"], "ptype": "g", "table": "casbin_rule"}	\N	2026-05-27 10:37:39.659265	\N	\N
116	ASSIGN_USER_ROLE	user123	admin	{"type": "user_role_assignment", "success": true}	\N	2026-05-27 10:37:39.667099	\N	\N
117	ADD_POLICY	1	admin	{"rule": ["1", "admin"], "ptype": "g", "table": "casbin_rule"}	\N	2026-05-27 10:37:52.422349	\N	\N
118	ASSIGN_USER_ROLE	1	admin	{"type": "user_role_assignment", "success": true}	\N	2026-05-27 10:37:52.425166	\N	\N
119	CREATE_EXTERNAL_USER_ROLE_MAP	devendar	33	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 11:00:33.944446	\N	\N
120	CREATE_EXTERNAL_USER_ROLE_MAP	test02	34	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 11:13:21.272872	\N	\N
121	CREATE_EXTERNAL_USER_ROLE_MAP	test03	35	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 11:25:39.354513	\N	\N
122	CREATE_EXTERNAL_USER_ROLE_MAP	test04	36	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 11:27:15.376596	\N	\N
123	CREATE_EXTERNAL_USER_ROLE_MAP	test05	37	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 11:30:10.237783	\N	\N
124	CREATE_EXTERNAL_USER_ROLE_MAP	test06	38	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 11:32:44.766403	\N	\N
125	CREATE_EXTERNAL_USER_ROLE_MAP	test07	39	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 12:02:47.169724	\N	\N
126	CREATE_EXTERNAL_USER_ROLE_MAP	pawan	40	{"type": "external_user_role_mapping", "roleId": 11}	\N	2026-05-27 12:03:26.330286	\N	\N
127	DELETE_EXTERNAL_USER_ROLE_MAP	pawan	11	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-27 12:25:43.633726	\N	\N
128	CREATE_EXTERNAL_USER_ROLE_MAP	pawan	42	{"type": "external_user_role_mapping", "roleId": 11}	\N	2026-05-27 12:26:02.793466	\N	\N
129	CREATE_EXTERNAL_USER_ROLE_MAP	arpit	43	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 12:52:09.375339	\N	\N
130	CREATE_EXTERNAL_USER_ROLE_MAP	daman.singh	44	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-27 13:20:38.081619	\N	\N
131	UPDATE_EXTERNAL_USER_ROLE_MAP	pawan	42	{"type": "external_user_role_mapping", "newRoleId": 11, "oldRoleId": 11, "byPathRole": true}	\N	2026-05-27 13:45:05.201183	\N	\N
132	UPDATE_EXTERNAL_USER_ROLE_MAP	test06	38	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-27 13:45:39.812013	\N	\N
133	CREATE_EXTERNAL_USER_ROLE_MAP	sai	45	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 13:46:36.051031	\N	\N
134	UPDATE_EXTERNAL_USER_ROLE_MAP	test05	37	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-27 13:56:58.485931	\N	\N
135	REPLACE_ROLE_CATALOG_PERMS	all	52	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-05-27 13:58:28.45449	\N	\N
136	ADD_ROLE	all	\N	{"type": "role_creation", "success": true}	\N	2026-05-27 13:58:28.459552	\N	\N
137	CREATE_EXTERNAL_USER_ROLE_MAP	prashant2	46	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-05-27 14:00:10.091663	\N	\N
138	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant2	46	{"type": "external_user_role_mapping", "newRoleId": 11, "oldRoleId": 52, "byPathRole": true}	\N	2026-05-27 14:00:28.747541	\N	\N
139	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant2	46	{"type": "external_user_role_mapping", "newRoleId": 52, "oldRoleId": 11, "byPathRole": true}	\N	2026-05-27 14:00:59.769109	\N	\N
140	UPDATE_EXTERNAL_USER_ROLE_MAP	ashish	8	{"type": "external_user_role_mapping", "newRoleId": 52, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-27 14:02:11.027673	\N	\N
141	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant2	46	{"type": "external_user_role_mapping", "newRoleId": 6, "oldRoleId": 52, "byPathRole": true}	\N	2026-05-27 14:10:20.859118	\N	\N
142	CREATE_EXTERNAL_USER_ROLE_MAP	prashant3	47	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 14:11:07.237915	\N	\N
143	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant3	47	{"type": "external_user_role_mapping", "newRoleId": 5, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-27 14:11:18.146555	\N	\N
144	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant3	47	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 5, "byPathRole": true}	\N	2026-05-27 14:11:29.943308	\N	\N
145	CREATE_EXTERNAL_USER_ROLE_MAP	abc	48	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 14:38:28.414352	\N	\N
146	CREATE_EXTERNAL_USER_ROLE_MAP	p1	49	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 14:43:21.33933	\N	\N
147	UPDATE_EXTERNAL_USER_ROLE_MAP	p1	49	{"type": "external_user_role_mapping", "newRoleId": 5, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-27 14:43:36.653074	\N	\N
148	CREATE_EXTERNAL_USER_ROLE_MAP	sam	50	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 14:49:16.454045	\N	\N
149	CREATE_EXTERNAL_USER_ROLE_MAP	pl	51	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 14:58:55.805915	\N	\N
150	UPDATE_EXTERNAL_USER_ROLE_MAP	pl	51	{"type": "external_user_role_mapping", "newRoleId": 7, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-27 14:59:07.094176	\N	\N
151	UPDATE_EXTERNAL_USER_ROLE_MAP	sam	50	{"type": "external_user_role_mapping", "newRoleId": 8, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-27 14:59:23.864606	\N	\N
152	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant2	46	{"type": "external_user_role_mapping", "newRoleId": 11, "oldRoleId": 6, "byPathRole": true}	\N	2026-05-27 14:59:41.541306	\N	\N
153	DELETE_EXTERNAL_USER_ROLE_MAP	pl	7	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-27 14:59:51.52796	\N	\N
154	DELETE_EXTERNAL_USER_ROLE_MAP	sam	8	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-27 15:00:13.650828	\N	\N
155	DELETE_EXTERNAL_USER_ROLE_MAP	test02	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-27 15:00:39.759946	\N	\N
156	DELETE_EXTERNAL_USER_ROLE_MAP	sajad	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-27 15:00:47.234067	\N	\N
157	DELETE_EXTERNAL_USER_ROLE_MAP	raju	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-27 15:00:53.597045	\N	\N
158	DELETE_EXTERNAL_USER_ROLE_MAP	xyz	11	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-27 15:01:19.849265	\N	\N
159	CREATE_EXTERNAL_USER_ROLE_MAP	aradhya	52	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-27 15:02:10.818636	\N	\N
160	REPLACE_ROLE_CATALOG_PERMS	tb-user	61	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-27 15:05:45.177475	\N	\N
161	ADD_ROLE	tb-user	\N	{"type": "role_creation", "success": true}	\N	2026-05-27 15:05:45.181531	\N	\N
162	CREATE_EXTERNAL_USER_ROLE_MAP	pkuser	53	{"type": "external_user_role_mapping", "roleId": 61}	\N	2026-05-27 15:06:21.857396	\N	\N
163	DELETE_EXTERNAL_USER_ROLE_MAP	pkuser	61	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-27 15:06:33.803533	\N	\N
164	DELETE_EXTERNAL_USER_ROLE_MAP	prashant2	11	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-28 05:06:43.137271	\N	\N
165	CREATE_EXTERNAL_USER_ROLE_MAP	ashish.sharma	54	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-28 05:32:48.218253	\N	\N
166	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant3	47	{"type": "external_user_role_mapping", "newRoleId": 11, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-28 05:33:45.819149	\N	\N
167	UPDATE_EXTERNAL_USER_ROLE_MAP	sai	45	{"type": "external_user_role_mapping", "newRoleId": 11, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-28 05:34:01.8239	\N	\N
168	CREATE_EXTERNAL_USER_ROLE_MAP	parivartan	55	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-05-28 05:34:39.575491	\N	\N
169	CREATE_EXTERNAL_USER_ROLE_MAP	user1	56	{"type": "external_user_role_mapping", "roleId": 61}	\N	2026-05-28 05:35:16.607395	\N	\N
170	UPDATE_EXTERNAL_USER_ROLE_MAP	user1	56	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 61, "byPathRole": true}	\N	2026-05-28 05:35:30.037721	\N	\N
171	UPDATE_EXTERNAL_USER_ROLE_MAP	user1	56	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-28 05:46:29.950196	\N	\N
172	UPDATE_EXTERNAL_USER_ROLE_MAP	user1	56	{"type": "external_user_role_mapping", "newRoleId": 61, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-28 06:26:11.50336	\N	\N
173	UPDATE_EXTERNAL_USER_ROLE_MAP	user1	56	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 61, "byPathRole": true}	\N	2026-05-28 06:26:32.946191	\N	\N
174	DELETE_EXTERNAL_USER_ROLE_MAP	sai	11	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-28 09:03:57.95015	\N	\N
175	DELETE_EXTERNAL_USER_ROLE_MAP	poll	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-28 11:08:40.70584	\N	\N
176	CREATE_EXTERNAL_USER_ROLE_MAP	poll	58	{"type": "external_user_role_mapping", "roleId": 7}	\N	2026-05-28 11:09:06.446689	\N	\N
177	UPDATE_EXTERNAL_USER_ROLE_MAP	poll	58	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 7, "byPathRole": true}	\N	2026-05-28 11:11:17.393351	\N	\N
178	CREATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	59	{"type": "external_user_role_mapping", "roleId": "61"}	\N	2026-05-29 09:07:34.992421	\N	\N
179	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	59	{"type": "external_user_role_mapping", "newRoleId": 5, "oldRoleId": 61, "byPathRole": true}	\N	2026-05-29 09:09:36.070509	\N	\N
180	DELETE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	5	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-29 09:11:10.64464	\N	\N
181	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	60	{"type": "external_user_role_mapping", "roleId": "61"}	\N	2026-05-29 09:13:58.570423	\N	\N
182	CREATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	61	{"type": "external_user_role_mapping", "roleId": "61"}	\N	2026-05-29 09:15:35.993725	\N	\N
183	REPLACE_ROLE_CATALOG_PERMS	tb-user	61	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-29 09:16:26.412107	\N	\N
225	CREATE_EXTERNAL_USER_ROLE_MAP	him12	83	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-09 09:45:39.289336	\N	\N
184	UPDATE_ROLE	tb-user	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbpam", "value": "tbpam"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsyslog", "value": "tbsyslog"}], "description": ""}, "catalogPermissionIds": [2], "catalogPermissionIdsSynced": true}	\N	2026-05-29 09:16:26.415233	\N	\N
185	UPDATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	61	{"type": "external_user_role_mapping", "newRoleId": 11, "oldRoleId": 61, "byPathRole": true}	\N	2026-05-29 09:17:45.317322	\N	\N
186	REPLACE_ROLE_CATALOG_PERMS	all	52	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-29 09:25:35.984175	\N	\N
187	UPDATE_ROLE	all	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbva", "value": "tbva"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbiam", "value": "tbiam"}], "description": ""}, "catalogPermissionIds": [2], "catalogPermissionIdsSynced": true}	\N	2026-05-29 09:25:35.988315	\N	\N
188	CREATE_EXTERNAL_USER_ROLE_MAP	prashant	62	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-05-29 09:27:04.685509	\N	\N
189	CREATE_EXTERNAL_USER_ROLE_MAP	userprashant	64	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-05-29 09:27:59.932948	\N	\N
190	DELETE_EXTERNAL_USER_ROLE_MAP	prashant	52	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-05-29 09:28:10.873534	\N	\N
191	UPDATE_EXTERNAL_USER_ROLE_MAP	ashish	8	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 52, "byPathRole": true}	\N	2026-05-29 09:52:50.970869	\N	\N
192	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	65	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-29 09:56:48.345275	\N	\N
193	UPDATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	65	{"type": "external_user_role_mapping", "newRoleId": 61, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-29 10:09:41.925241	\N	\N
194	CREATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	66	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-29 10:10:16.250574	\N	\N
195	CREATE_EXTERNAL_USER_ROLE_MAP	sai.krishna	67	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-29 12:01:14.603057	\N	\N
196	UPDATE_EXTERNAL_USER_ROLE_MAP	sai.krishna	67	{"type": "external_user_role_mapping", "newRoleId": 61, "oldRoleId": 9, "byPathRole": true}	\N	2026-05-30 05:12:09.813394	\N	\N
197	REPLACE_ROLE_CATALOG_PERMS	tb-user	61	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-05-30 05:13:58.452893	\N	\N
198	UPDATE_ROLE	tb-user	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbpam", "value": "tbpam"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsyslog", "value": "tbsyslog"}], "description": ""}, "catalogPermissionIds": [1], "catalogPermissionIdsSynced": true}	\N	2026-05-30 05:13:58.456485	\N	\N
199	REPLACE_ROLE_CATALOG_PERMS	tb-user	61	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-05-30 05:14:15.23137	\N	\N
200	UPDATE_ROLE	tb-user	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbpam", "value": "tbpam"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsyslog", "value": "tbsyslog"}], "description": ""}, "catalogPermissionIds": [2], "catalogPermissionIdsSynced": true}	\N	2026-05-30 05:14:15.234609	\N	\N
201	CREATE_EXTERNAL_USER_ROLE_MAP	devendra.singh	68	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-05-30 05:14:58.049018	\N	\N
202	CREATE_EXTERNAL_USER_ROLE_MAP	useruser	69	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-02 04:39:30.153776	\N	\N
203	UPDATE_EXTERNAL_USER_ROLE_MAP	useruser	69	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 9, "byPathRole": true}	\N	2026-06-02 05:06:57.676442	\N	\N
204	UPDATE_EXTERNAL_USER_ROLE_MAP	useruser	69	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 9, "byPathRole": true}	\N	2026-06-02 05:09:09.10147	\N	\N
205	UPDATE_EXTERNAL_USER_ROLE_MAP	useruser	69	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 9, "byPathRole": true}	\N	2026-06-02 05:11:32.202105	\N	\N
206	UPDATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	65	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 61, "byPathRole": true}	\N	2026-06-02 11:38:10.826033	\N	\N
207	CREATE_EXTERNAL_USER_ROLE_MAP	monika.indore	70	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-06-02 11:38:24.326088	\N	\N
208	CREATE_EXTERNAL_USER_ROLE_MAP	guacadmin	71	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-02 12:58:04.251682	\N	\N
209	REPLACE_ROLE_CATALOG_PERMS	tester222	72	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-03 09:55:54.61887	\N	\N
210	ADD_ROLE	tester222	\N	{"type": "role_creation", "success": true}	\N	2026-06-03 09:55:54.700169	\N	\N
211	CREATE_EXTERNAL_USER_ROLE_MAP	shashwat.dwivedi	72	{"type": "external_user_role_mapping", "roleId": "9"}	\N	2026-06-03 12:39:45.950892	\N	\N
212	CREATE_EXTERNAL_USER_ROLE_MAP	ashish2	74	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-04 10:47:49.841111	\N	\N
213	ADD_POLICY	tbiam-admin	tbiam-admin	{"rule": ["tbiam-admin", "tbiam-admin"], "ptype": "g", "table": "casbin_rule"}	\N	2026-06-08 13:32:09.423388	\N	\N
214	ADD_POLICY	tbiam-admin	admin	{"rule": ["tbiam-admin", "admin"], "ptype": "g", "table": "casbin_rule"}	\N	2026-06-08 13:32:09.554919	\N	\N
215	CREATE_EXTERNAL_USER_ROLE_MAP	him1	75	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-09 06:41:44.047125	\N	\N
216	CREATE_EXTERNAL_USER_ROLE_MAP	him2	76	{"type": "external_user_role_mapping", "roleId": 2}	\N	2026-06-09 06:42:10.994001	\N	\N
217	CREATE_EXTERNAL_USER_ROLE_MAP	him4	77	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-09 06:50:50.260574	\N	\N
218	CREATE_EXTERNAL_USER_ROLE_MAP	him6	78	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-09 09:00:07.020953	\N	\N
219	CREATE_EXTERNAL_USER_ROLE_MAP	him7	79	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-09 09:04:32.102414	\N	\N
220	CREATE_EXTERNAL_USER_ROLE_MAP	him8	80	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-09 09:36:16.266518	\N	\N
221	CREATE_EXTERNAL_USER_ROLE_MAP	him10	81	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-09 09:37:46.874644	\N	\N
222	DELETE_EXTERNAL_USER_ROLE_MAP	him7	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-09 09:38:06.205401	\N	\N
223	DELETE_EXTERNAL_USER_ROLE_MAP	him10	52	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-09 09:38:21.962252	\N	\N
224	CREATE_EXTERNAL_USER_ROLE_MAP	him11	82	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-09 09:40:15.927233	\N	\N
226	UPDATE_EXTERNAL_USER_ROLE_MAP	him8	80	{"type": "external_user_role_mapping", "newRoleId": 52, "oldRoleId": 9, "byPathRole": true}	\N	2026-06-09 09:48:05.637486	\N	\N
227	UPDATE_EXTERNAL_USER_ROLE_MAP	him8	80	{"type": "external_user_role_mapping", "newRoleId": 9, "oldRoleId": 52, "byPathRole": true}	\N	2026-06-09 09:48:25.262826	\N	\N
228	CREATE_EXTERNAL_USER_ROLE_MAP	him15	84	{"type": "external_user_role_mapping", "roleId": 11}	\N	2026-06-09 09:49:32.338095	\N	\N
229	CREATE_EXTERNAL_USER_ROLE_MAP	him16	85	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-09 09:50:11.667873	\N	\N
230	REPLACE_ROLE_CATALOG_PERMS	testing1	149	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-09 09:51:04.889068	\N	\N
231	ADD_ROLE	testing1	\N	{"type": "role_creation", "success": true}	\N	2026-06-09 09:51:04.893269	\N	\N
232	CREATE_EXTERNAL_USER_ROLE_MAP	pk3	86	{"type": "external_user_role_mapping", "roleId": 149}	\N	2026-06-09 09:52:46.108393	\N	\N
233	DELETE_EXTERNAL_USER_ROLE_MAP	pk3	149	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-09 09:54:23.03651	\N	\N
234	CREATE_EXTERNAL_USER_ROLE_MAP	pk3	87	{"type": "external_user_role_mapping", "roleId": 149}	\N	2026-06-09 09:55:44.354342	\N	\N
235	REMOVE_ROLE	testing1	\N	{"type": "role_removal"}	\N	2026-06-09 09:56:13.74465	\N	\N
236	CREATE_EXTERNAL_USER_ROLE_MAP	test01	88	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-09 10:23:35.729456	\N	\N
237	CREATE_EXTERNAL_USER_ROLE_MAP	test02	89	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-09 10:24:29.928176	\N	\N
238	CREATE_EXTERNAL_USER_ROLE_MAP	test02	90	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-10 06:50:37.142439	\N	\N
239	DELETE_EXTERNAL_USER_ROLE_MAP	test02	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-10 06:51:52.358005	\N	\N
240	CREATE_EXTERNAL_USER_ROLE_MAP	him12	91	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-10 06:52:43.464065	\N	\N
241	CREATE_EXTERNAL_USER_ROLE_MAP	test08	92	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-10 07:05:15.281474	\N	\N
242	CREATE_EXTERNAL_USER_ROLE_MAP	test01	93	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-10 07:17:46.521431	\N	\N
243	DELETE_EXTERNAL_USER_ROLE_MAP	test01	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-10 07:18:12.272412	\N	\N
244	DELETE_EXTERNAL_USER_ROLE_MAP	test01	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-10 07:18:12.290412	\N	\N
245	CREATE_EXTERNAL_USER_ROLE_MAP	test01	94	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-10 07:18:12.381213	\N	\N
246	CREATE_EXTERNAL_USER_ROLE_MAP	test01	95	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-10 07:18:45.587312	\N	\N
247	CREATE_EXTERNAL_USER_ROLE_MAP	sai1	96	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-10 09:06:07.822287	\N	\N
248	CREATE_EXTERNAL_USER_ROLE_MAP	sai2	97	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-10 09:08:06.842256	\N	\N
249	CREATE_EXTERNAL_USER_ROLE_MAP	monika	98	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-10 11:03:18.563702	\N	\N
250	REPLACE_ROLE_CATALOG_PERMS	poll2	156	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-10 11:18:08.975687	\N	\N
251	ADD_ROLE	poll2	\N	{"type": "role_creation", "success": true}	\N	2026-06-10 11:18:08.980354	\N	\N
252	CREATE_EXTERNAL_USER_ROLE_MAP	prashant123	99	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-11 09:26:47.527442	\N	\N
253	CREATE_EXTERNAL_USER_ROLE_MAP	him222	100	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-11 13:50:31.222124	\N	\N
254	REMOVE_FILTERED_POLICY	admin	\N	{"ptype": "g", "table": "casbin_rule", "removed": 2, "fieldIndex": 0, "fieldValues": ["admin"]}	\N	2026-06-11 13:52:15.726251	\N	\N
255	REPLACE_ROLE_CATALOG_PERMS	admin	123	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-11 13:52:15.815764	\N	\N
256	UPDATE_ROLE	admin	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "cybersio", "value": "cybersio"}, {"label": "astra ai", "value": "astra ai"}, {"label": "tbiam", "value": "tbiam"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbva", "value": "tbva"}], "description": "CyberSIO platform admin"}, "catalogPermissionIds": [1], "catalogPermissionIdsSynced": true}	\N	2026-06-11 13:52:15.81924	\N	\N
257	CREATE_EXTERNAL_USER_ROLE_MAP	chandra	101	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-12 09:28:18.542849	\N	\N
258	REPLACE_ROLE_CATALOG_PERMS	restricted_admin	169	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-12 09:32:19.437768	\N	\N
259	ADD_ROLE	restricted_admin	\N	{"type": "role_creation", "success": true}	\N	2026-06-12 09:32:19.444955	\N	\N
260	REPLACE_ROLE_CATALOG_PERMS	nacuser	170	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-06-12 09:33:02.826397	\N	\N
261	ADD_ROLE	nacuser	\N	{"type": "role_creation", "success": true}	\N	2026-06-12 09:33:02.830266	\N	\N
262	CREATE_EXTERNAL_USER_ROLE_MAP	chandra1	102	{"type": "external_user_role_mapping", "roleId": 169}	\N	2026-06-12 09:33:50.938681	\N	\N
263	CREATE_EXTERNAL_USER_ROLE_MAP	chandra2	103	{"type": "external_user_role_mapping", "roleId": 170}	\N	2026-06-12 09:39:15.152948	\N	\N
264	CREATE_EXTERNAL_USER_ROLE_MAP	ashish	104	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-12 09:41:13.728315	\N	\N
265	CREATE_EXTERNAL_USER_ROLE_MAP	him1	105	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-12 09:41:33.153688	\N	\N
266	REMOVE_ROLE	nacuser	\N	{"type": "role_removal"}	\N	2026-06-12 09:47:32.623821	\N	\N
267	REPLACE_ROLE_CATALOG_PERMS	read_only	171	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-06-12 09:47:56.003961	\N	\N
268	ADD_ROLE	read_only	\N	{"type": "role_creation", "success": true}	\N	2026-06-12 09:47:56.007231	\N	\N
269	CREATE_EXTERNAL_USER_ROLE_MAP	chandra3	106	{"type": "external_user_role_mapping", "roleId": 171}	\N	2026-06-12 09:49:12.021521	\N	\N
270	CREATE_EXTERNAL_USER_ROLE_MAP	barbie	107	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-12 11:37:12.140364	\N	\N
271	CREATE_EXTERNAL_USER_ROLE_MAP	testing	108	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-12 11:42:42.999826	\N	\N
272	CREATE_EXTERNAL_USER_ROLE_MAP	monika.indore	109	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-13 06:27:54.889329	\N	\N
273	REPLACE_ROLE_CATALOG_PERMS	admin	123	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-13 06:33:54.045598	\N	\N
436	CREATE_EXTERNAL_USER_ROLE_MAP	deployer	166	{"type": "external_user_role_mapping", "roleId": 255}	\N	2026-06-29 07:30:58.021843	\N	\N
274	UPDATE_ROLE	admin	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbsiem", "value": "tbsiem"}], "description": "CyberSIO platform admin"}, "catalogPermissionIds": [1], "catalogPermissionIdsSynced": true}	\N	2026-06-13 06:33:54.050132	\N	\N
275	DELETE_EXTERNAL_USER_ROLE_MAP	ashish	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-13 06:35:45.717558	\N	\N
276	REPLACE_ROLE_CATALOG_PERMS	admin	123	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-13 06:37:36.196096	\N	\N
277	UPDATE_ROLE	admin	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbsiem", "value": "tbsiem"}, {"label": "tbiam", "value": "tbiam"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbva", "value": "tbva"}], "description": "CyberSIO platform admin"}, "catalogPermissionIds": [1], "catalogPermissionIdsSynced": true}	\N	2026-06-13 06:37:36.200498	\N	\N
278	CREATE_EXTERNAL_USER_ROLE_MAP	monika	110	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-15 05:15:31.786894	\N	\N
279	CREATE_EXTERNAL_USER_ROLE_MAP	ashish	111	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-16 05:31:28.277046	\N	\N
280	CREATE_EXTERNAL_USER_ROLE_MAP	dev1	112	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-16 09:50:48.759064	\N	\N
281	CREATE_EXTERNAL_USER_ROLE_MAP	test12	113	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-16 10:22:45.139413	\N	\N
282	CREATE_EXTERNAL_USER_ROLE_MAP	test123	115	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-16 10:30:53.513116	\N	\N
283	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu	116	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-16 10:47:59.362284	\N	\N
284	CREATE_EXTERNAL_USER_ROLE_MAP	ashish11	117	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 05:31:08.719878	\N	\N
285	CREATE_EXTERNAL_USER_ROLE_MAP	Ramesh	118	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 06:10:47.006972	\N	\N
286	CREATE_EXTERNAL_USER_ROLE_MAP	monika	119	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-23 06:12:04.480493	\N	\N
287	CREATE_EXTERNAL_USER_ROLE_MAP	Ramesh1	120	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 08:41:05.226132	\N	\N
288	CREATE_EXTERNAL_USER_ROLE_MAP	prashant_totp	121	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 10:14:25.834186	\N	\N
289	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:25:04.749139	\N	\N
290	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:26:33.915891	\N	\N
291	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:27:59.556114	\N	\N
292	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:28:01.353946	\N	\N
293	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:29:30.636886	\N	\N
294	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:32:11.449747	\N	\N
295	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:32:13.945216	\N	\N
296	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:33:51.013902	\N	\N
297	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 10:35:10.007626	\N	\N
298	CREATE_EXTERNAL_USER_ROLE_MAP	monu	122	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 11:24:30.748363	\N	\N
299	CREATE_EXTERNAL_USER_ROLE_MAP	ccc	123	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 11:25:31.191244	\N	\N
300	CREATE_EXTERNAL_USER_ROLE_MAP	kkk	124	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 11:27:49.718066	\N	\N
301	CREATE_EXTERNAL_USER_ROLE_MAP	aaa	125	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 11:28:52.186702	\N	\N
302	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 11:38:43.315865	\N	\N
303	SYNC_SSO_USER_CATALOG_ROLES	9d6963fd-6428-4f3c-91ac-cb808fa05da9	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 11:39:36.000818	\N	\N
304	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 11:56:38.648367	\N	\N
305	CREATE_EXTERNAL_USER_ROLE_MAP	mmm	126	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-23 12:18:12.919564	\N	\N
306	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 12:21:36.55288	\N	\N
307	SYNC_SSO_USER_CATALOG_ROLES	7632d958-0b6f-4051-8701-b26c28b19414	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-23 12:44:46.381632	\N	\N
308	SYNC_SSO_USER_CATALOG_ROLES	9d6963fd-6428-4f3c-91ac-cb808fa05da9	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 03:34:24.405779	\N	\N
309	SYNC_SSO_USER_CATALOG_ROLES	9d6963fd-6428-4f3c-91ac-cb808fa05da9	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 03:55:42.045316	\N	\N
310	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 03:57:21.853719	\N	\N
311	SYNC_SSO_USER_CATALOG_ROLES	f1f7f9bd-034d-439d-b08a-7f1e065a02f7	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 04:11:30.09291	\N	\N
312	CREATE_EXTERNAL_USER_ROLE_MAP	cs3	127	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-24 04:37:44.292313	\N	\N
313	CREATE_EXTERNAL_USER_ROLE_MAP	ueba	128	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-24 04:51:03.762212	\N	\N
314	SYNC_SSO_USER_CATALOG_ROLES	9d6963fd-6428-4f3c-91ac-cb808fa05da9	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 05:01:24.779412	\N	\N
315	CREATE_EXTERNAL_USER_ROLE_MAP	sharp	129	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-24 05:23:13.147958	\N	\N
316	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 05:27:24.461439	\N	\N
317	CREATE_EXTERNAL_USER_ROLE_MAP	totp	130	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-24 05:28:13.103496	\N	\N
318	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 05:28:15.263842	\N	\N
319	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 06:38:57.125318	\N	\N
320	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 06:45:10.589156	\N	\N
321	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 06:52:23.84981	\N	\N
322	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 06:52:37.694853	\N	\N
323	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 06:55:53.938786	\N	\N
324	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 06:57:51.098006	\N	\N
325	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 07:04:40.133983	\N	\N
326	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 07:10:48.063689	\N	\N
327	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 07:25:03.404479	\N	\N
328	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 07:35:35.115058	\N	\N
329	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 07:35:37.311658	\N	\N
330	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 07:36:01.083153	\N	\N
331	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 08:11:35.987809	\N	\N
332	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 08:11:36.362867	\N	\N
333	SYNC_SSO_USER_CATALOG_ROLES	f1f7f9bd-034d-439d-b08a-7f1e065a02f7	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 08:21:01.380829	\N	\N
334	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 08:43:42.363506	\N	\N
335	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 08:44:06.536193	\N	\N
336	CREATE_EXTERNAL_USER_ROLE_MAP	faa	131	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-24 08:52:27.491459	\N	\N
337	SYNC_SSO_USER_CATALOG_ROLES	f1f7f9bd-034d-439d-b08a-7f1e065a02f7	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 08:54:12.953953	\N	\N
338	SYNC_SSO_USER_CATALOG_ROLES	53abf51c-354c-4008-945d-ffa79d3fca73	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 09:00:18.460169	\N	\N
339	SYNC_SSO_USER_CATALOG_ROLES	f1f7f9bd-034d-439d-b08a-7f1e065a02f7	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 09:05:12.299125	\N	\N
340	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 09:25:47.592563	\N	\N
341	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 09:36:43.944114	\N	\N
342	CREATE_EXTERNAL_USER_ROLE_MAP	cyber	132	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-24 09:48:02.736675	\N	\N
343	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 09:49:44.519592	\N	\N
344	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 09:56:39.643445	\N	\N
345	CREATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	133	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-24 10:08:01.946163	\N	\N
346	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 10:11:21.376704	\N	\N
347	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 10:22:12.198754	\N	\N
348	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 10:22:47.192963	\N	\N
349	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 10:25:10.241429	\N	\N
350	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 10:25:26.688999	\N	\N
351	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 10:30:31.548239	\N	\N
352	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 10:47:46.972486	\N	\N
353	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 11:01:20.727722	\N	\N
354	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 11:05:32.707606	\N	\N
355	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 11:06:58.518526	\N	\N
356	SYNC_SSO_USER_CATALOG_ROLES	f1f7f9bd-034d-439d-b08a-7f1e065a02f7	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 11:07:25.414052	\N	\N
357	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 11:21:26.489341	\N	\N
358	CREATE_EXTERNAL_USER_ROLE_MAP	bugtest	134	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-24 12:46:06.298546	\N	\N
359	CREATE_EXTERNAL_USER_ROLE_MAP	test	135	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-24 13:24:01.070585	\N	\N
360	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 15:31:01.206852	\N	\N
361	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 17:10:02.115482	\N	\N
362	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-24 17:13:35.631395	\N	\N
363	DELETE_EXTERNAL_USER_ROLE_MAP	sharp	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-24 19:37:30.436286	\N	\N
364	SYNC_SSO_USER_CATALOG_ROLES	9d6963fd-6428-4f3c-91ac-cb808fa05da9	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 03:51:12.13972	\N	\N
365	SYNC_SSO_USER_CATALOG_ROLES	9f509420-bd19-4522-8430-941fd72ee45a	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 04:27:27.646392	\N	\N
366	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu2	136	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-25 04:33:04.0084	\N	\N
367	SYNC_SSO_USER_CATALOG_ROLES	9d6963fd-6428-4f3c-91ac-cb808fa05da9	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 05:24:45.070885	\N	\N
368	REMOVE_FILTERED_POLICY	tbiam-admin	\N	{"ptype": "g", "table": "casbin_rule", "removed": 2, "fieldIndex": 0, "fieldValues": ["tbiam-admin"]}	\N	2026-06-25 05:51:55.614512	\N	\N
369	REPLACE_ROLE_CATALOG_PERMS	tbiam-admin	120	{"type": "role_perm_mapping", "permIds": [1, 319]}	\N	2026-06-25 05:51:55.788958	\N	\N
370	UPDATE_ROLE	tbiam-admin	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbiam", "value": "tbiam"}, {"label": "tbpam", "value": "tbpam"}], "description": "TB IAM admin — /iam console"}, "catalogPermissionIds": [1, 319], "catalogPermissionIdsSynced": true}	\N	2026-06-25 05:51:55.791677	\N	\N
371	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 06:49:34.397316	\N	\N
372	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 08:37:25.068808	\N	\N
373	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 08:40:39.381901	\N	\N
374	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu3	137	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-25 08:49:47.826763	\N	\N
375	REPLACE_ROLE_CATALOG_PERMS	admin	123	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-25 08:51:09.843442	\N	\N
376	UPDATE_ROLE	admin	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "tbsiem", "value": "tbsiem"}, {"label": "tbiam", "value": "tbiam"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbva", "value": "tbva"}, {"label": "ai soc", "value": "ai soc"}], "description": "CyberSIO platform admin"}, "catalogPermissionIds": [1], "catalogPermissionIdsSynced": true}	\N	2026-06-25 08:51:09.846148	\N	\N
377	CREATE_EXTERNAL_USER_ROLE_MAP	arpita	138	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-25 08:56:06.84941	\N	\N
378	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 09:29:03.951061	\N	\N
379	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 09:53:17.153068	\N	\N
380	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 09:56:50.952927	\N	\N
381	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-25 10:24:56.709721	\N	\N
382	ADD_POLICY	tbiam-admin	tbiam-admin	{"rule": ["tbiam-admin", "tbiam-admin"], "ptype": "g", "table": "casbin_rule"}	\N	2026-06-25 10:38:48.913002	\N	\N
383	ADD_POLICY	tbiam-admin	admin	{"rule": ["tbiam-admin", "admin"], "ptype": "g", "table": "casbin_rule"}	\N	2026-06-25 10:38:48.9729	\N	\N
384	UPDATE_EXTERNAL_USER_ROLE_MAP	test01	94	{"type": "external_user_role_mapping", "newRoleId": 123, "oldRoleId": 52, "byPathRole": true}	\N	2026-06-25 11:25:24.994403	\N	\N
385	SYNC_SSO_USER_CATALOG_ROLES	6deedfeb-19ab-4d46-8f40-b0ef979590ed	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-26 03:53:40.956867	\N	\N
386	CREATE_EXTERNAL_USER_ROLE_MAP	syslog	139	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-26 05:39:38.759902	\N	\N
387	CREATE_EXTERNAL_USER_ROLE_MAP	vinay	140	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-26 06:16:25.868072	\N	\N
388	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-26 06:17:13.866694	\N	\N
389	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-26 06:26:20.742247	\N	\N
390	CREATE_EXTERNAL_USER_ROLE_MAP	devendra.singh	141	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-26 09:40:02.015539	\N	\N
391	DELETE_EXTERNAL_USER_ROLE_MAP	aaa	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-26 09:42:16.87345	\N	\N
392	CREATE_EXTERNAL_USER_ROLE_MAP	aaa	142	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-06-26 09:42:16.975901	\N	\N
393	REMOVE_FILTERED_POLICY	user	\N	{"ptype": "g", "table": "casbin_rule", "removed": 2, "fieldIndex": 0, "fieldValues": ["user"]}	\N	2026-06-26 09:49:19.905466	\N	\N
394	REPLACE_ROLE_CATALOG_PERMS	user	124	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-06-26 09:49:19.995417	\N	\N
395	UPDATE_ROLE	user	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "cybersio", "value": "cybersio"}, {"label": "tbiam", "value": "tbiam"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbva", "value": "tbva"}], "description": "CyberSIO platform user"}, "catalogPermissionIds": [1], "catalogPermissionIdsSynced": true}	\N	2026-06-26 09:49:19.997946	\N	\N
396	DELETE_EXTERNAL_USER_ROLE_MAP	aaa	124	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-26 09:50:53.777918	\N	\N
397	CREATE_EXTERNAL_USER_ROLE_MAP	aaa	143	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-26 09:50:53.874733	\N	\N
398	CREATE_EXTERNAL_USER_ROLE_MAP	pune	144	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-26 12:22:30.134091	\N	\N
399	REPLACE_ROLE_CATALOG_PERMS	dummyrole	230	{"type": "role_perm_mapping", "permIds": [401, 1]}	\N	2026-06-26 12:30:40.280724	\N	\N
400	ADD_ROLE	dummyrole	\N	{"type": "role_creation", "success": true}	\N	2026-06-26 12:30:40.285049	\N	\N
401	CREATE_EXTERNAL_USER_ROLE_MAP	tester5	145	{"type": "external_user_role_mapping", "roleId": 230}	\N	2026-06-26 12:31:00.115525	\N	\N
402	REMOVE_ROLE	dummyrole	\N	{"type": "role_removal"}	\N	2026-06-26 12:31:12.922993	\N	\N
403	CREATE_EXTERNAL_USER_ROLE_MAP	pune1	146	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-26 12:57:37.994543	\N	\N
404	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-27 03:32:14.727239	\N	\N
405	CREATE_EXTERNAL_USER_ROLE_MAP	billy	147	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-27 04:48:15.234751	\N	\N
406	CREATE_EXTERNAL_USER_ROLE_MAP	aradhya.katiyar	148	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-27 05:06:11.967639	\N	\N
407	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	149	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-27 06:07:40.55258	\N	\N
408	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	150	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-27 06:39:40.983269	\N	\N
409	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	152	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-27 06:43:26.256825	\N	\N
410	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	153	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-27 06:47:33.319401	\N	\N
411	DELETE_EXTERNAL_USER_ROLE_MAP	jyoti	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-27 07:05:20.331246	\N	\N
412	DELETE_EXTERNAL_USER_ROLE_MAP	jyoti	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-27 07:05:59.071415	\N	\N
413	DELETE_EXTERNAL_USER_ROLE_MAP	jyoti	52	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-27 07:06:04.867649	\N	\N
414	CREATE_EXTERNAL_USER_ROLE_MAP	shashwat.dwivedi	155	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-27 07:17:42.657543	\N	\N
415	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	156	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-27 08:11:22.684125	\N	\N
416	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	157	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-06-27 08:15:21.466404	\N	\N
417	CREATE_EXTERNAL_USER_ROLE_MAP	tester 5	158	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-29 04:12:17.731282	\N	\N
418	CREATE_EXTERNAL_USER_ROLE_MAP	tester 5	159	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-29 04:12:35.470989	\N	\N
419	CREATE_EXTERNAL_USER_ROLE_MAP	tester  5	160	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-29 04:14:11.879429	\N	\N
420	CREATE_EXTERNAL_USER_ROLE_MAP	tester                          5	161	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-29 04:14:43.885396	\N	\N
421	DELETE_EXTERNAL_USER_ROLE_MAP	tester                          5	52	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-29 04:14:56.793839	\N	\N
422	DELETE_EXTERNAL_USER_ROLE_MAP	tester  5	52	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-29 04:15:02.429552	\N	\N
423	DELETE_EXTERNAL_USER_ROLE_MAP	tester 5	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-29 04:15:07.297353	\N	\N
424	DELETE_EXTERNAL_USER_ROLE_MAP	tester 5	52	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-29 04:15:07.314408	\N	\N
425	SYNC_SSO_USER_CATALOG_ROLES	6deedfeb-19ab-4d46-8f40-b0ef979590ed	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 05:22:56.135115	\N	\N
426	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 05:26:28.42814	\N	\N
427	SYNC_SSO_USER_CATALOG_ROLES	7f275459-d668-4d8f-aa1d-fe21c09285bc	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 06:21:21.716089	\N	\N
428	CREATE_EXTERNAL_USER_ROLE_MAP	guacuser	162	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-29 06:35:05.88867	\N	\N
429	CREATE_EXTERNAL_USER_ROLE_MAP	userrole	163	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-06-29 06:55:03.566642	\N	\N
430	CREATE_EXTERNAL_USER_ROLE_MAP	aiya	164	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-29 07:15:11.975053	\N	\N
431	CREATE_EXTERNAL_USER_ROLE_MAP	liya	165	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-06-29 07:17:37.147429	\N	\N
432	REPLACE_ROLE_CATALOG_PERMS	deployer	255	{"type": "role_perm_mapping", "permIds": [400]}	\N	2026-06-29 07:29:52.110808	\N	\N
433	ADD_ROLE	deployer	\N	{"type": "role_creation", "success": true}	\N	2026-06-29 07:29:52.116343	\N	\N
434	REPLACE_ROLE_CATALOG_PERMS	approver	256	{"type": "role_perm_mapping", "permIds": [401]}	\N	2026-06-29 07:30:14.387224	\N	\N
435	ADD_ROLE	approver	\N	{"type": "role_creation", "success": true}	\N	2026-06-29 07:30:14.394021	\N	\N
437	CREATE_EXTERNAL_USER_ROLE_MAP	approver	167	{"type": "external_user_role_mapping", "roleId": 256}	\N	2026-06-29 07:31:31.383937	\N	\N
438	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	168	{"type": "external_user_role_mapping", "roleId": 256}	\N	2026-06-29 08:36:47.264561	\N	\N
439	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	169	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-29 08:36:47.304101	\N	\N
440	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	170	{"type": "external_user_role_mapping", "roleId": 169}	\N	2026-06-29 08:36:47.33829	\N	\N
441	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	171	{"type": "external_user_role_mapping", "roleId": 255}	\N	2026-06-29 08:36:47.360757	\N	\N
442	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	172	{"type": "external_user_role_mapping", "roleId": 156}	\N	2026-06-29 08:36:47.376607	\N	\N
443	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	173	{"type": "external_user_role_mapping", "roleId": 171}	\N	2026-06-29 08:36:47.390462	\N	\N
444	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti	174	{"type": "external_user_role_mapping", "roleId": 7}	\N	2026-06-29 08:36:47.415745	\N	\N
445	CREATE_EXTERNAL_USER_ROLE_MAP	jyot i	175	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-29 08:39:30.469044	\N	\N
446	DELETE_EXTERNAL_USER_ROLE_MAP	jyot i	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-06-29 08:39:49.446757	\N	\N
447	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:05:35.04493	\N	\N
448	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:08:42.532716	\N	\N
449	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:10:05.165503	\N	\N
450	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:10:57.23046	\N	\N
451	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:11:24.31295	\N	\N
452	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:11:26.888234	\N	\N
453	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:11:56.784079	\N	\N
454	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:11:57.705721	\N	\N
455	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:12:13.565059	\N	\N
456	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:12:34.824735	\N	\N
457	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:12:52.328033	\N	\N
458	SYNC_SSO_USER_CATALOG_ROLES	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:14:55.103062	\N	\N
459	SYNC_SSO_USER_CATALOG_ROLES	6fe5be9b-91db-4003-abc7-20fbe71413b1	tbiam-admin	{"type": "sso_user_role_sync", "realm": "adaptive", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:18:02.049613	\N	\N
460	SYNC_SSO_USER_CATALOG_ROLES	6fe5be9b-91db-4003-abc7-20fbe71413b1	tbiam-admin	{"type": "sso_user_role_sync", "realm": "adaptive", "roleNames": ["tbiam-admin"]}	\N	2026-06-29 09:20:52.414005	\N	\N
461	SYNC_SSO_USER_CATALOG_ROLES	0c464481-8323-4634-9c00-b3457d21ea41	tbiam-user-1	{"type": "sso_user_role_sync", "realm": "adaptive", "roleNames": ["tbiam-user-1"]}	\N	2026-06-29 09:24:51.746274	\N	\N
462	SYNC_SSO_USER_CATALOG_ROLES	0c464481-8323-4634-9c00-b3457d21ea41	tbiam-user-1	{"type": "sso_user_role_sync", "realm": "adaptive", "roleNames": ["tbiam-user-1"]}	\N	2026-06-29 09:32:44.62469	\N	\N
463	SYNC_SSO_USER_CATALOG_ROLES	0c464481-8323-4634-9c00-b3457d21ea41	tbiam-user-1	{"type": "sso_user_role_sync", "realm": "adaptive", "roleNames": ["tbiam-user-1"]}	\N	2026-06-29 09:34:09.707337	\N	\N
464	SYNC_SSO_USER_CATALOG_ROLES	0c464481-8323-4634-9c00-b3457d21ea41	tbiam-user-1	{"type": "sso_user_role_sync", "realm": "adaptive", "roleNames": ["tbiam-user-1"]}	\N	2026-06-29 09:36:08.833859	\N	\N
465	SYNC_SSO_USER_CATALOG_ROLES	0aaa2802-4ed0-4fe6-a407-6eab754f3fbc	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-30 04:19:53.195811	\N	\N
466	CREATE_EXTERNAL_USER_ROLE_MAP	ashish.sharma	176	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-30 05:11:00.864168	\N	\N
467	CREATE_EXTERNAL_USER_ROLE_MAP	ashish.sharma	177	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-30 05:11:00.951331	\N	\N
468	SYNC_SSO_USER_CATALOG_ROLES	e5dfb28a-b058-4abd-a03d-feb400b88139	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-30 05:13:04.005762	\N	\N
469	CREATE_EXTERNAL_USER_ROLE_MAP	utkarsh	178	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-30 05:16:31.440236	\N	\N
470	SYNC_SSO_USER_CATALOG_ROLES	0aaa2802-4ed0-4fe6-a407-6eab754f3fbc	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-30 05:25:17.720307	\N	\N
471	SYNC_SSO_USER_CATALOG_ROLES	0aaa2802-4ed0-4fe6-a407-6eab754f3fbc	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-30 05:33:59.959099	\N	\N
472	CREATE_EXTERNAL_USER_ROLE_MAP	saurabh	179	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-30 06:18:31.635774	\N	\N
473	SYNC_SSO_USER_CATALOG_ROLES	6deedfeb-19ab-4d46-8f40-b0ef979590ed	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-06-30 07:29:42.933312	\N	\N
474	SYNC_SSO_USER_CATALOG_ROLES	1cfb81ae-1f35-4558-ae11-65fb5b1d655e	tbiam-user-1	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-user-1"]}	\N	2026-06-30 09:33:54.689305	\N	\N
475	CREATE_EXTERNAL_USER_ROLE_MAP	gautam.kumar	180	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-30 09:39:42.875465	\N	\N
476	CREATE_EXTERNAL_USER_ROLE_MAP	gautam.kumar	181	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-30 09:39:42.888269	\N	\N
477	CREATE_EXTERNAL_USER_ROLE_MAP	gautam	182	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-06-30 09:42:17.79062	\N	\N
478	CREATE_EXTERNAL_USER_ROLE_MAP	gautam	183	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-06-30 09:42:17.802681	\N	\N
479	SYNC_SSO_USER_CATALOG_ROLES	e5dfb28a-b058-4abd-a03d-feb400b88139	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-01 04:34:36.23172	\N	\N
480	SYNC_SSO_USER_CATALOG_ROLES	0aaa2802-4ed0-4fe6-a407-6eab754f3fbc	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-01 07:10:22.457193	\N	\N
481	SYNC_SSO_USER_CATALOG_ROLES	6deedfeb-19ab-4d46-8f40-b0ef979590ed	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-01 07:11:46.59707	\N	\N
482	SYNC_SSO_USER_CATALOG_ROLES	0aaa2802-4ed0-4fe6-a407-6eab754f3fbc	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-01 08:56:49.666487	\N	\N
483	SYNC_SSO_USER_CATALOG_ROLES	6deedfeb-19ab-4d46-8f40-b0ef979590ed	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-01 08:58:45.725066	\N	\N
484	CREATE_EXTERNAL_USER_ROLE_MAP	test_user2	184	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-01 09:49:16.91085	\N	\N
485	CREATE_EXTERNAL_USER_ROLE_MAP	test2	185	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-01 09:49:51.462471	\N	\N
486	REPLACE_ROLE_CATALOG_PERMS	role-test-_2	274	{"type": "role_perm_mapping", "permIds": [401]}	\N	2026-07-01 09:52:56.976514	\N	\N
487	ADD_ROLE	role-test-_2	\N	{"type": "role_creation", "success": true}	\N	2026-07-01 09:52:56.980312	\N	\N
488	REPLACE_ROLE_CATALOG_PERMS	role-_test-2	275	{"type": "role_perm_mapping", "permIds": [401]}	\N	2026-07-01 09:54:42.103828	\N	\N
489	ADD_ROLE	role-_test-2	\N	{"type": "role_creation", "success": true}	\N	2026-07-01 09:54:42.107845	\N	\N
490	REPLACE_ROLE_CATALOG_PERMS	role-_test-2	275	{"type": "role_perm_mapping", "permIds": [401]}	\N	2026-07-01 09:55:25.519063	\N	\N
491	UPDATE_ROLE	role-_test-2	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "ai soc", "value": "ai soc"}, {"label": "astra ai", "value": "astra ai"}], "description": ""}, "catalogPermissionIds": [401], "catalogPermissionIdsSynced": true}	\N	2026-07-01 09:55:25.522018	\N	\N
492	REMOVE_ROLE	role-_test-2	\N	{"type": "role_removal"}	\N	2026-07-01 09:56:07.02161	\N	\N
493	REMOVE_ROLE	role-test-_2	\N	{"type": "role_removal"}	\N	2026-07-01 09:56:14.97423	\N	\N
494	SYNC_SSO_USER_CATALOG_ROLES	e5dfb28a-b058-4abd-a03d-feb400b88139	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-01 10:02:46.485529	\N	\N
495	SYNC_SSO_USER_CATALOG_ROLES	0aaa2802-4ed0-4fe6-a407-6eab754f3fbc	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-01 10:19:44.080284	\N	\N
496	SYNC_SSO_USER_CATALOG_ROLES	0aaa2802-4ed0-4fe6-a407-6eab754f3fbc	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-03 04:26:21.260878	\N	\N
497	CREATE_EXTERNAL_USER_ROLE_MAP	air	186	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-03 05:06:31.242413	\N	\N
498	SYNC_SSO_USER_CATALOG_ROLES	e5dfb28a-b058-4abd-a03d-feb400b88139	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-03 05:07:16.446894	\N	\N
499	CREATE_EXTERNAL_USER_ROLE_MAP	divyanshu	187	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-03 05:20:46.527803	\N	\N
500	SYNC_SSO_USER_CATALOG_ROLES	e5dfb28a-b058-4abd-a03d-feb400b88139	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-03 07:28:13.464234	\N	\N
501	SYNC_SSO_USER_CATALOG_ROLES	e5dfb28a-b058-4abd-a03d-feb400b88139	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-03 09:44:38.515925	\N	\N
502	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-06 05:42:47.988746	\N	\N
503	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-06 06:00:31.699937	\N	\N
504	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-06 06:02:22.201416	\N	\N
505	CREATE_EXTERNAL_USER_ROLE_MAP	!@#$%	188	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-06 06:04:50.058255	\N	\N
506	DELETE_EXTERNAL_USER_ROLE_MAP	!@#$%	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-06 06:05:14.815374	\N	\N
507	CREATE_EXTERNAL_USER_ROLE_MAP	!@#$%	189	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-07-06 06:05:14.914465	\N	\N
508	CREATE_EXTERNAL_USER_ROLE_MAP	systemuser	190	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-07 04:47:33.374126	\N	\N
509	CREATE_EXTERNAL_USER_ROLE_MAP	barbie1	191	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-07 07:21:12.688062	\N	\N
510	CREATE_EXTERNAL_USER_ROLE_MAP	gautam11	192	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-07 11:04:25.030127	\N	\N
511	REPLACE_ROLE_CATALOG_PERMS	l2	308	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-07-08 06:24:27.89868	\N	\N
512	ADD_ROLE	l2	\N	{"type": "role_creation", "success": true}	\N	2026-07-08 06:24:27.903474	\N	\N
513	DELETE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-08 12:37:29.050399	\N	\N
514	DELETE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	9	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-08 12:37:29.051337	\N	\N
515	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	193	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-07-08 12:45:53.267309	\N	\N
516	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-09 04:56:44.161643	\N	\N
517	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	194	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-09 05:18:13.423679	\N	\N
518	CREATE_EXTERNAL_USER_ROLE_MAP	jaggu	195	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-09 09:48:54.75584	\N	\N
519	CREATE_EXTERNAL_USER_ROLE_MAP	jaggu	196	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-07-09 09:48:54.770932	\N	\N
520	CREATE_EXTERNAL_USER_ROLE_MAP	happy	197	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 04:50:41.387792	\N	\N
521	CREATE_EXTERNAL_USER_ROLE_MAP	happy1	198	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 05:59:40.630458	\N	\N
522	CREATE_EXTERNAL_USER_ROLE_MAP	8ac365f6-8dff-4239-98f3-fe9d102a4fab	199	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.549129	\N	\N
523	CREATE_EXTERNAL_USER_ROLE_MAP	e6b0e21a-d055-4dfe-9291-2196bb698ca0	200	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.623387	\N	\N
524	CREATE_EXTERNAL_USER_ROLE_MAP	91446b94-4651-47b1-9653-644087e8c4b8	201	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.667745	\N	\N
525	CREATE_EXTERNAL_USER_ROLE_MAP	82fee94b-7107-4191-b8aa-184bc17260a1	202	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.720839	\N	\N
526	CREATE_EXTERNAL_USER_ROLE_MAP	23f033aa-69dc-4378-bb4b-281c26192ae1	203	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.765337	\N	\N
527	CREATE_EXTERNAL_USER_ROLE_MAP	62349d27-0aa3-49b0-b9f8-76098b35ac57	204	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.803431	\N	\N
528	CREATE_EXTERNAL_USER_ROLE_MAP	32530ea6-0398-4d42-8019-3d5ff379e3fe	205	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.850439	\N	\N
529	CREATE_EXTERNAL_USER_ROLE_MAP	2f045e73-0822-485b-94cc-3b40c1b441c6	206	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.894076	\N	\N
530	CREATE_EXTERNAL_USER_ROLE_MAP	db8d1c48-7958-4782-b452-fe4325929d7c	207	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.938495	\N	\N
531	CREATE_EXTERNAL_USER_ROLE_MAP	3c0709de-6023-4d4a-9ba7-d9975712154c	208	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:00.975749	\N	\N
532	CREATE_EXTERNAL_USER_ROLE_MAP	fc49c8e1-5ae1-4768-9c75-c855a5f1300b	209	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.007641	\N	\N
533	CREATE_EXTERNAL_USER_ROLE_MAP	57074c3f-84fd-4a9a-8b91-0fed1bd27982	210	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.041714	\N	\N
534	CREATE_EXTERNAL_USER_ROLE_MAP	de29ecef-ae96-4ced-bac8-e782f3d08afa	211	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.072896	\N	\N
535	CREATE_EXTERNAL_USER_ROLE_MAP	e46685c6-da1d-44a9-8a29-223b56488044	212	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.108079	\N	\N
536	CREATE_EXTERNAL_USER_ROLE_MAP	e3c9293b-7fe0-4828-944d-5ce867e85509	213	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.139495	\N	\N
537	CREATE_EXTERNAL_USER_ROLE_MAP	92970877-c786-4f60-888a-5cba09bf04a9	214	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.175271	\N	\N
538	CREATE_EXTERNAL_USER_ROLE_MAP	cf7c9642-28ce-4851-8277-99b4eb4a3787	215	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.216449	\N	\N
539	CREATE_EXTERNAL_USER_ROLE_MAP	a2e06bec-18c9-4529-a07d-14151eee9527	216	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.255917	\N	\N
540	CREATE_EXTERNAL_USER_ROLE_MAP	857f2540-c278-4a33-b41f-45007f0160b0	217	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.292455	\N	\N
541	CREATE_EXTERNAL_USER_ROLE_MAP	01124169-9af5-46b6-af17-8066f3eed0fd	218	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.330381	\N	\N
542	CREATE_EXTERNAL_USER_ROLE_MAP	8a14a5c1-3926-4b23-9cb9-dfadb391a866	219	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.369589	\N	\N
543	CREATE_EXTERNAL_USER_ROLE_MAP	e52a1a16-fcf2-426a-901c-205de729d34b	220	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.410842	\N	\N
544	CREATE_EXTERNAL_USER_ROLE_MAP	43bd887d-41fc-48d5-9f71-0fcb3c356017	221	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.44991	\N	\N
545	CREATE_EXTERNAL_USER_ROLE_MAP	ad967b3a-daf5-48e3-9ad9-3b765bdc9cf5	222	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.49172	\N	\N
546	CREATE_EXTERNAL_USER_ROLE_MAP	44a5366e-1080-4881-bad1-f05a66d9b8b0	223	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.533096	\N	\N
547	CREATE_EXTERNAL_USER_ROLE_MAP	37a4e409-7a99-4458-897d-926e96fcabe3	224	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.568086	\N	\N
548	CREATE_EXTERNAL_USER_ROLE_MAP	0a7cdf86-86f1-43d9-857f-a4bb1c895718	225	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.604104	\N	\N
549	CREATE_EXTERNAL_USER_ROLE_MAP	37d69480-6aec-402d-893b-18a6d4d0f9ca	226	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.641752	\N	\N
550	CREATE_EXTERNAL_USER_ROLE_MAP	8fc92b4b-6e7f-48bb-b24e-015d589ad3c1	227	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.682408	\N	\N
551	CREATE_EXTERNAL_USER_ROLE_MAP	c99b5d4a-a1d3-4e49-b1bf-9e85f287b6ae	228	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.721887	\N	\N
552	CREATE_EXTERNAL_USER_ROLE_MAP	b533c89f-a93d-48f8-9832-7f484a7f0957	229	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.762083	\N	\N
553	CREATE_EXTERNAL_USER_ROLE_MAP	fc8272cc-5dc8-4416-9286-35745128a70b	230	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.805775	\N	\N
554	CREATE_EXTERNAL_USER_ROLE_MAP	8b0f866c-7af7-478d-b644-00e1ad173cc1	231	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.842854	\N	\N
555	CREATE_EXTERNAL_USER_ROLE_MAP	2ec699b6-b58f-4661-aa9f-068e0d321f3c	232	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.900078	\N	\N
556	CREATE_EXTERNAL_USER_ROLE_MAP	bbfe6483-3258-4d63-86d7-6e5fcf3df69e	233	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.940608	\N	\N
557	CREATE_EXTERNAL_USER_ROLE_MAP	288d3b12-d1ed-4a3a-afca-4931aba5d785	234	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:01.977037	\N	\N
558	CREATE_EXTERNAL_USER_ROLE_MAP	4a0f8a0f-c6b0-470c-8989-a6e29cea7049	235	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.015221	\N	\N
559	CREATE_EXTERNAL_USER_ROLE_MAP	ad1af36d-99a5-44c6-bd8e-cca09c05f499	236	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.051851	\N	\N
560	CREATE_EXTERNAL_USER_ROLE_MAP	ce9ee371-c506-4157-9d23-d6c6730dcad7	237	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.091701	\N	\N
561	CREATE_EXTERNAL_USER_ROLE_MAP	9e284b7a-9a6a-4a51-801e-2bce6f38634a	238	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.129926	\N	\N
562	CREATE_EXTERNAL_USER_ROLE_MAP	fddf5422-619f-4883-a703-10f6ed921a7c	239	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.171859	\N	\N
563	CREATE_EXTERNAL_USER_ROLE_MAP	19f84707-a79f-434a-a471-4054c75b9c4f	240	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.213063	\N	\N
564	CREATE_EXTERNAL_USER_ROLE_MAP	bdf696a6-13ef-4a17-bb93-e634fa18909d	241	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.25129	\N	\N
565	CREATE_EXTERNAL_USER_ROLE_MAP	a4a84566-6410-464c-bc46-dbadeb39abfd	242	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.287345	\N	\N
566	CREATE_EXTERNAL_USER_ROLE_MAP	241b3315-b758-415e-8996-23c1acb511b7	243	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.323439	\N	\N
567	CREATE_EXTERNAL_USER_ROLE_MAP	1392f2fa-0132-488f-9ec1-85fdd632e950	244	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.368477	\N	\N
568	CREATE_EXTERNAL_USER_ROLE_MAP	4b5dd639-e5f4-49ba-82bb-e549157e93f8	245	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.411315	\N	\N
569	CREATE_EXTERNAL_USER_ROLE_MAP	c91556b5-b97e-4433-ab08-57f09d47b4a1	246	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.449124	\N	\N
570	CREATE_EXTERNAL_USER_ROLE_MAP	0b1bd1f8-1208-4235-8ba9-0b8dca8bc8c1	247	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.489265	\N	\N
571	CREATE_EXTERNAL_USER_ROLE_MAP	97738a2a-6293-4404-951f-c54a6ae08a5a	248	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.528226	\N	\N
572	CREATE_EXTERNAL_USER_ROLE_MAP	5dfa6b98-b8c5-43df-8578-6b2e2e19a3b9	249	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.563281	\N	\N
573	CREATE_EXTERNAL_USER_ROLE_MAP	c02ec2eb-3adc-4e35-86b4-ab315b5ba078	250	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.602336	\N	\N
574	CREATE_EXTERNAL_USER_ROLE_MAP	e2ec1da3-d42d-42ad-b332-67d0c62852f3	251	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.644517	\N	\N
575	CREATE_EXTERNAL_USER_ROLE_MAP	0ad57a53-ea5e-4d17-91ec-e6fab32e865f	252	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.68599	\N	\N
576	CREATE_EXTERNAL_USER_ROLE_MAP	72d353f2-e4a1-4182-9222-ccc197af0b9c	253	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.73607	\N	\N
577	CREATE_EXTERNAL_USER_ROLE_MAP	0febba43-4213-4bd2-a2e4-7c38cc0f7915	254	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.775324	\N	\N
578	CREATE_EXTERNAL_USER_ROLE_MAP	729db4bc-ed30-4430-8bec-56ed318b167f	255	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:02.816564	\N	\N
579	CREATE_EXTERNAL_USER_ROLE_MAP	3b03142b-7d59-4d57-9847-39b1a04b83d6	256	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.261682	\N	\N
580	CREATE_EXTERNAL_USER_ROLE_MAP	15574607-c31b-4068-96f4-f2a89e8c816a	257	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.382322	\N	\N
581	CREATE_EXTERNAL_USER_ROLE_MAP	9bf4eb42-470c-4bb7-8d61-d47947f82651	258	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.463803	\N	\N
582	CREATE_EXTERNAL_USER_ROLE_MAP	28aa8dc5-a3d5-4bb4-b661-15a9f3c70bee	259	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.499345	\N	\N
583	CREATE_EXTERNAL_USER_ROLE_MAP	b0be1e9e-c416-4b4e-a5eb-cb9ff5fd2d90	260	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.52813	\N	\N
584	CREATE_EXTERNAL_USER_ROLE_MAP	6248b4fd-8845-463f-81d0-75c496ede5c9	261	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.564571	\N	\N
585	CREATE_EXTERNAL_USER_ROLE_MAP	7a07ba6b-5944-45af-b5fc-18fb96086b2c	262	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.632602	\N	\N
586	CREATE_EXTERNAL_USER_ROLE_MAP	60119594-0574-484d-ab82-c391c8b2930e	263	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.672522	\N	\N
587	CREATE_EXTERNAL_USER_ROLE_MAP	12cd57f5-a44e-42e3-92e7-ff956b3d32e1	264	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.705818	\N	\N
588	CREATE_EXTERNAL_USER_ROLE_MAP	9abc4702-2d25-4ba5-813a-2e52c8aecc51	265	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.741201	\N	\N
589	CREATE_EXTERNAL_USER_ROLE_MAP	a27af6d5-7f9b-4730-b2fe-b2f2aae7d9d8	266	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.780259	\N	\N
590	CREATE_EXTERNAL_USER_ROLE_MAP	2cf3016f-0a98-4c76-85cd-2ddbd2966398	267	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.817297	\N	\N
591	CREATE_EXTERNAL_USER_ROLE_MAP	fd17975e-781d-4e0d-a0b2-40622dd213a7	268	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.852212	\N	\N
592	CREATE_EXTERNAL_USER_ROLE_MAP	10e41cc2-eeb4-438a-ab96-25ff9e0b2ce9	269	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.886756	\N	\N
593	CREATE_EXTERNAL_USER_ROLE_MAP	14f60608-43bd-41bc-b3e4-bbe3f429f499	270	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.927138	\N	\N
594	CREATE_EXTERNAL_USER_ROLE_MAP	5981e259-2bd9-4849-9d67-fdd06b6e9d75	271	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.966351	\N	\N
595	CREATE_EXTERNAL_USER_ROLE_MAP	b90a760d-dce5-42de-b1b1-f85cb28911ff	272	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:03.998321	\N	\N
596	CREATE_EXTERNAL_USER_ROLE_MAP	fdcb5735-dcd6-4540-9447-7e71ddbca8e1	273	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.036529	\N	\N
597	CREATE_EXTERNAL_USER_ROLE_MAP	2ab6df73-fbed-4e5c-8565-91c3b5b6b226	274	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.075061	\N	\N
598	CREATE_EXTERNAL_USER_ROLE_MAP	654dbb90-7db2-4f67-a89c-a7117caa305a	275	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.114484	\N	\N
599	CREATE_EXTERNAL_USER_ROLE_MAP	fbc947f3-78a6-45cd-b29c-a5dd611fde02	276	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.155815	\N	\N
600	CREATE_EXTERNAL_USER_ROLE_MAP	5d8451fb-e82c-4cbd-8d06-be23ac621b4d	277	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.197022	\N	\N
601	CREATE_EXTERNAL_USER_ROLE_MAP	675b37de-4016-4563-b9c5-401101062f87	278	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.236055	\N	\N
602	CREATE_EXTERNAL_USER_ROLE_MAP	0c5c83cf-b737-4fac-8e51-5e9ad4a3e7a9	279	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.275398	\N	\N
603	CREATE_EXTERNAL_USER_ROLE_MAP	fa5f0723-c687-444c-9923-a6e59ac5055d	280	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.311804	\N	\N
604	CREATE_EXTERNAL_USER_ROLE_MAP	99641aee-5205-4248-a56a-7ea778dde461	281	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.349991	\N	\N
605	CREATE_EXTERNAL_USER_ROLE_MAP	0417dab2-9e1f-401f-9c16-748cd2044cd1	282	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.38803	\N	\N
606	CREATE_EXTERNAL_USER_ROLE_MAP	dd6db484-7865-498a-8617-641214dea3c8	283	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.431969	\N	\N
607	CREATE_EXTERNAL_USER_ROLE_MAP	fdf64823-e204-4c4d-a532-d81f30f286ab	284	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.472429	\N	\N
608	CREATE_EXTERNAL_USER_ROLE_MAP	ca660dfc-72ea-45b7-bb80-2d26ab0ba14c	285	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 06:48:04.517898	\N	\N
609	CREATE_EXTERNAL_USER_ROLE_MAP	arvind.kumar	290	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-10 07:02:22.638337	\N	\N
610	DELETE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-10 07:02:39.944485	\N	\N
611	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	319	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-10 07:06:57.136403	\N	\N
612	CREATE_EXTERNAL_USER_ROLE_MAP	aa1bf1b5-cb51-49ae-bdb8-4b2b2707d649	379	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:06.890775	\N	\N
613	CREATE_EXTERNAL_USER_ROLE_MAP	3fd8f496-51ed-4708-a532-0fd3d9245e37	380	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:06.946021	\N	\N
614	CREATE_EXTERNAL_USER_ROLE_MAP	cb5fd66d-a271-456d-a090-a3a5930b6720	381	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:06.989993	\N	\N
615	CREATE_EXTERNAL_USER_ROLE_MAP	daac0287-0719-4696-9f89-fe712cd0e477	382	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.032096	\N	\N
616	CREATE_EXTERNAL_USER_ROLE_MAP	1c971663-8e37-43fa-9d28-9a7586d9e3f5	383	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.072288	\N	\N
617	CREATE_EXTERNAL_USER_ROLE_MAP	2376cecf-f4dc-442f-b6e0-be3b9b4eb0da	384	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.107492	\N	\N
618	CREATE_EXTERNAL_USER_ROLE_MAP	2c38665d-6662-4a7d-a066-7cb005b5c6ec	385	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.141957	\N	\N
619	CREATE_EXTERNAL_USER_ROLE_MAP	a8c64b21-2139-4b20-83d6-9500fd506ba0	386	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.181721	\N	\N
620	CREATE_EXTERNAL_USER_ROLE_MAP	b2d9b2d5-2a83-4028-a56a-5de15f2ee7a8	387	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.220579	\N	\N
621	CREATE_EXTERNAL_USER_ROLE_MAP	a206c5d9-f1d4-4fb0-b6a1-b77eae95410e	388	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.255436	\N	\N
622	CREATE_EXTERNAL_USER_ROLE_MAP	48dac494-9a8b-4ac2-a6ba-1e1cc42d1a84	389	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.293463	\N	\N
623	CREATE_EXTERNAL_USER_ROLE_MAP	a906b72d-102f-476b-8bb2-3a2e5c0cd2ee	390	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:07:07.336694	\N	\N
624	DELETE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-10 07:09:08.759265	\N	\N
625	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	432	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-07-10 07:11:43.534642	\N	\N
626	CREATE_EXTERNAL_USER_ROLE_MAP	d3f92c41-b2c3-4cb5-b7d5-c79853b16bd0	588	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:49:36.090576	\N	\N
627	CREATE_EXTERNAL_USER_ROLE_MAP	bc94b277-fccb-4811-8465-51965aab4b0c	589	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:49:36.131719	\N	\N
628	CREATE_EXTERNAL_USER_ROLE_MAP	f08fb0bf-1656-4962-8cae-0ccaaec26130	590	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:49:36.170433	\N	\N
629	CREATE_EXTERNAL_USER_ROLE_MAP	de04cf17-b1b7-49f3-9d6d-26151040563f	591	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:49:36.209606	\N	\N
630	CREATE_EXTERNAL_USER_ROLE_MAP	69957efa-d5dc-4450-98be-11d92edb1124	592	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:49:36.255215	\N	\N
631	CREATE_EXTERNAL_USER_ROLE_MAP	4948b151-dc9a-48ed-8fb9-5fe181e620f6	593	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:49:36.298747	\N	\N
632	CREATE_EXTERNAL_USER_ROLE_MAP	cbac3a67-b6ca-4b53-bf75-54d85d74c9c1	594	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 07:49:36.337844	\N	\N
633	CREATE_EXTERNAL_USER_ROLE_MAP	kaka	598	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 09:21:03.3377	\N	\N
634	CREATE_EXTERNAL_USER_ROLE_MAP	papu	599	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-10 09:47:53.411614	\N	\N
635	DELETE_EXTERNAL_USER_ROLE_MAP	papu	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-10 09:48:08.054944	\N	\N
636	CREATE_EXTERNAL_USER_ROLE_MAP	arvind.test	600	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 09:52:02.144989	\N	\N
637	CREATE_EXTERNAL_USER_ROLE_MAP	prashant.kumar	601	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-07-10 10:02:04.902868	\N	\N
638	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-10 10:14:56.846648	\N	\N
639	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-10 10:41:12.195879	\N	\N
640	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-10 10:42:16.235903	\N	\N
641	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-10 10:43:36.631463	\N	\N
642	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-10 11:16:17.591707	\N	\N
643	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-10 12:27:52.857955	\N	\N
644	DELETE_EXTERNAL_USER_ROLE_MAP	himanshu2	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-10 13:45:49.977066	\N	\N
645	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu2	602	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-10 13:45:50.060672	\N	\N
646	CREATE_EXTERNAL_USER_ROLE_MAP	Administrator	603	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:00.974579	\N	\N
647	CREATE_EXTERNAL_USER_ROLE_MAP	arvind.kumar	604	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:01.09215	\N	\N
648	CREATE_EXTERNAL_USER_ROLE_MAP	jay.veer	605	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:01.633944	\N	\N
649	CREATE_EXTERNAL_USER_ROLE_MAP	saurabh.singh	606	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:01.741674	\N	\N
650	CREATE_EXTERNAL_USER_ROLE_MAP	anubhav.yadav	607	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:01.98119	\N	\N
651	CREATE_EXTERNAL_USER_ROLE_MAP	arpita.rai	608	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:02.226898	\N	\N
652	CREATE_EXTERNAL_USER_ROLE_MAP	gaurav.verma	609	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:02.333529	\N	\N
653	CREATE_EXTERNAL_USER_ROLE_MAP	harshit.kumar	610	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:02.436563	\N	\N
654	CREATE_EXTERNAL_USER_ROLE_MAP	samarth.shakya	611	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:02.537006	\N	\N
655	CREATE_EXTERNAL_USER_ROLE_MAP	sanjana.kumari	612	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:02.652081	\N	\N
656	CREATE_EXTERNAL_USER_ROLE_MAP	shashi.shahi	613	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:02.778601	\N	\N
657	CREATE_EXTERNAL_USER_ROLE_MAP	shubham.kumar	614	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:02.872576	\N	\N
658	CREATE_EXTERNAL_USER_ROLE_MAP	utkarsh.daniel	615	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:02.959711	\N	\N
659	CREATE_EXTERNAL_USER_ROLE_MAP	uttam.01	616	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:03.240947	\N	\N
660	CREATE_EXTERNAL_USER_ROLE_MAP	abhishek.saraswat	617	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:03.349286	\N	\N
661	CREATE_EXTERNAL_USER_ROLE_MAP	abhishek.shrivastav	618	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:03.450199	\N	\N
662	CREATE_EXTERNAL_USER_ROLE_MAP	abhishek.verma	619	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:03.540891	\N	\N
663	CREATE_EXTERNAL_USER_ROLE_MAP	akriti.marwah	620	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:03.716373	\N	\N
664	CREATE_EXTERNAL_USER_ROLE_MAP	aman.kukreja	621	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:03.813255	\N	\N
665	CREATE_EXTERNAL_USER_ROLE_MAP	amit.kumar	622	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:03.903155	\N	\N
666	CREATE_EXTERNAL_USER_ROLE_MAP	anmol.jindal	623	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:03.987439	\N	\N
667	CREATE_EXTERNAL_USER_ROLE_MAP	anshul.kumar	624	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.070332	\N	\N
668	CREATE_EXTERNAL_USER_ROLE_MAP	arpita.singh	625	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.152883	\N	\N
669	CREATE_EXTERNAL_USER_ROLE_MAP	arun.verma	626	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.227051	\N	\N
670	CREATE_EXTERNAL_USER_ROLE_MAP	ashirvad.dubey	627	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.329927	\N	\N
671	CREATE_EXTERNAL_USER_ROLE_MAP	bobby.marandi	628	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.428907	\N	\N
672	CREATE_EXTERNAL_USER_ROLE_MAP	deeksha.dhingra	629	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.534349	\N	\N
673	CREATE_EXTERNAL_USER_ROLE_MAP	deepak.pathak	630	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.638402	\N	\N
674	CREATE_EXTERNAL_USER_ROLE_MAP	devesh.rakheja	631	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.734662	\N	\N
675	CREATE_EXTERNAL_USER_ROLE_MAP	karan.deep	632	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.832412	\N	\N
676	CREATE_EXTERNAL_USER_ROLE_MAP	manish.mathuria	633	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:04.930065	\N	\N
677	CREATE_EXTERNAL_USER_ROLE_MAP	nipun.singh	634	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:05.041928	\N	\N
678	CREATE_EXTERNAL_USER_ROLE_MAP	nitesh.singh	635	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:05.135392	\N	\N
679	CREATE_EXTERNAL_USER_ROLE_MAP	parv.soni	636	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:05.230204	\N	\N
680	CREATE_EXTERNAL_USER_ROLE_MAP	payal.dhiman	637	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:05.326244	\N	\N
681	CREATE_EXTERNAL_USER_ROLE_MAP	rahul.sharma	638	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:05.419906	\N	\N
682	CREATE_EXTERNAL_USER_ROLE_MAP	sachin.chauhan	639	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:05.505833	\N	\N
683	CREATE_EXTERNAL_USER_ROLE_MAP	sahil.saini	640	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:05.594255	\N	\N
684	CREATE_EXTERNAL_USER_ROLE_MAP	shirshak.khanduri	641	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-11 05:19:05.683324	\N	\N
685	CREATE_EXTERNAL_USER_ROLE_MAP	jane	642	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-07-11 06:15:28.950478	\N	\N
686	REPLACE_ROLE_CATALOG_PERMS	dummy	333	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-07-11 06:57:50.120891	\N	\N
687	ADD_ROLE	dummy	\N	{"type": "role_creation", "success": true}	\N	2026-07-11 06:57:50.125897	\N	\N
688	REPLACE_ROLE_CATALOG_PERMS	dummy	333	{"type": "role_perm_mapping", "permIds": [1]}	\N	2026-07-11 06:58:01.513577	\N	\N
689	UPDATE_ROLE	dummy	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "ai soc", "value": "ai soc"}], "description": ""}, "catalogPermissionIds": [1], "catalogPermissionIdsSynced": true}	\N	2026-07-11 06:58:01.516878	\N	\N
690	REMOVE_ROLE	dummy	\N	{"type": "role_removal"}	\N	2026-07-11 06:58:16.825076	\N	\N
691	REPLACE_ROLE_CATALOG_PERMS	user	124	{"type": "role_perm_mapping", "permIds": [2]}	\N	2026-07-11 07:18:28.431421	\N	\N
692	UPDATE_ROLE	user	\N	{"type": "role_update", "updates": {"status": "active", "product": [{"label": "cybersio", "value": "cybersio"}, {"label": "tbiam", "value": "tbiam"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbva", "value": "tbva"}], "description": "CyberSIO platform user"}, "catalogPermissionIds": [2], "catalogPermissionIdsSynced": true}	\N	2026-07-11 07:18:28.435331	\N	\N
693	CREATE_EXTERNAL_USER_ROLE_MAP	demouser	643	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-07-13 06:57:17.628101	\N	\N
694	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-13 09:39:52.457106	\N	\N
695	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-13 09:40:28.891933	\N	\N
696	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-13 09:41:13.648803	\N	\N
697	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-13 09:42:28.530652	\N	\N
698	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-13 09:43:28.18772	\N	\N
699	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-13 09:44:54.032034	\N	\N
700	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu	644	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-14 05:51:11.060162	\N	\N
701	DELETE_EXTERNAL_USER_ROLE_MAP	happy1	124	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-14 06:18:21.99275	\N	\N
702	CREATE_EXTERNAL_USER_ROLE_MAP	happy1	645	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-14 06:18:22.104912	\N	\N
703	CREATE_EXTERNAL_USER_ROLE_MAP	gautam	646	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-07-14 10:08:45.235542	\N	\N
704	CREATE_EXTERNAL_USER_ROLE_MAP	himanshu.verma	647	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-15 07:05:43.975532	\N	\N
705	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-16 04:50:19.954147	\N	\N
706	CREATE_EXTERNAL_USER_ROLE_MAP	radhe.kr	648	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-17 06:28:02.432539	\N	\N
707	CREATE_EXTERNAL_USER_ROLE_MAP	demo	649	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-07-17 10:49:53.749446	\N	\N
708	CREATE_EXTERNAL_USER_ROLE_MAP	anuj.yadav	650	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 06:28:04.283084	\N	\N
709	CREATE_EXTERNAL_USER_ROLE_MAP	sync-test	651	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-20 12:30:13.749687	\N	\N
710	CREATE_EXTERNAL_USER_ROLE_MAP	swati.singh	652	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:04.651159	\N	\N
711	CREATE_EXTERNAL_USER_ROLE_MAP	tanishk.jaiswal	653	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:04.90187	\N	\N
712	CREATE_EXTERNAL_USER_ROLE_MAP	tanmoy.chattopadhyay	654	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:05.204465	\N	\N
713	CREATE_EXTERNAL_USER_ROLE_MAP	tushar.verma	655	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:05.461433	\N	\N
714	CREATE_EXTERNAL_USER_ROLE_MAP	vanshika.chanana	656	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:05.742389	\N	\N
715	CREATE_EXTERNAL_USER_ROLE_MAP	sankalp.garg	657	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:05.99514	\N	\N
716	CREATE_EXTERNAL_USER_ROLE_MAP	soumyadeep.nandi	658	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:06.364975	\N	\N
717	CREATE_EXTERNAL_USER_ROLE_MAP	soctools	659	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:06.615195	\N	\N
718	CREATE_EXTERNAL_USER_ROLE_MAP	domainadmin	660	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:06.895486	\N	\N
719	CREATE_EXTERNAL_USER_ROLE_MAP	jyoti.kumari	661	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:07.163759	\N	\N
720	CREATE_EXTERNAL_USER_ROLE_MAP	anubhav.verma	662	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:07.416346	\N	\N
721	CREATE_EXTERNAL_USER_ROLE_MAP	abhimanyu.kumar	663	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:07.673825	\N	\N
722	CREATE_EXTERNAL_USER_ROLE_MAP	tbnac	664	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:08.063149	\N	\N
723	CREATE_EXTERNAL_USER_ROLE_MAP	amit.mathur	665	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:55:08.468275	\N	\N
724	CREATE_EXTERNAL_USER_ROLE_MAP	pawan.bisht	666	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:01.774826	\N	\N
725	CREATE_EXTERNAL_USER_ROLE_MAP	saurabh.agarwal	667	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:02.226969	\N	\N
726	CREATE_EXTERNAL_USER_ROLE_MAP	chandra.shekhar	668	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:02.496384	\N	\N
727	CREATE_EXTERNAL_USER_ROLE_MAP	piyush.rai	669	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:02.759307	\N	\N
728	CREATE_EXTERNAL_USER_ROLE_MAP	mayank.hooda	670	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:03.018026	\N	\N
729	CREATE_EXTERNAL_USER_ROLE_MAP	devendra.01	671	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:03.264974	\N	\N
730	CREATE_EXTERNAL_USER_ROLE_MAP	vinay.kumar	672	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:03.505817	\N	\N
731	CREATE_EXTERNAL_USER_ROLE_MAP	kshitij.shakya	673	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:03.749493	\N	\N
732	CREATE_EXTERNAL_USER_ROLE_MAP	tushar.aggarwal	674	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:04.071647	\N	\N
733	CREATE_EXTERNAL_USER_ROLE_MAP	kunal.raj	675	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:04.317815	\N	\N
734	CREATE_EXTERNAL_USER_ROLE_MAP	anshul.saini	676	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:04.570307	\N	\N
735	CREATE_EXTERNAL_USER_ROLE_MAP	nishi.sharma	677	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:04.828261	\N	\N
736	CREATE_EXTERNAL_USER_ROLE_MAP	yash.sharma	678	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:05.083047	\N	\N
737	CREATE_EXTERNAL_USER_ROLE_MAP	deepanshu.bhardwaj	679	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:05.352394	\N	\N
738	CREATE_EXTERNAL_USER_ROLE_MAP	vedant.gupta	680	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:05.62201	\N	\N
739	CREATE_EXTERNAL_USER_ROLE_MAP	minal.gupta	681	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:05.883403	\N	\N
740	CREATE_EXTERNAL_USER_ROLE_MAP	ashutosh.singh	682	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:06.149152	\N	\N
741	CREATE_EXTERNAL_USER_ROLE_MAP	abhinav.pandey	683	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:06.396774	\N	\N
742	CREATE_EXTERNAL_USER_ROLE_MAP	gourav.thakur	684	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:06.633518	\N	\N
743	CREATE_EXTERNAL_USER_ROLE_MAP	adarsh.yadav	685	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:06.881039	\N	\N
744	CREATE_EXTERNAL_USER_ROLE_MAP	shrishti.01	686	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:07.133589	\N	\N
745	CREATE_EXTERNAL_USER_ROLE_MAP	aryan.chaudhary	687	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:07.388035	\N	\N
746	CREATE_EXTERNAL_USER_ROLE_MAP	Domain User	688	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:07.635906	\N	\N
747	CREATE_EXTERNAL_USER_ROLE_MAP	svc-keycloak	689	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:07.896409	\N	\N
748	CREATE_EXTERNAL_USER_ROLE_MAP	shivam.mehrota	690	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:08.158446	\N	\N
749	CREATE_EXTERNAL_USER_ROLE_MAP	divyanshu.tripathi	691	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:08.407729	\N	\N
750	CREATE_EXTERNAL_USER_ROLE_MAP	rohit.kumar	692	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:08.659677	\N	\N
751	CREATE_EXTERNAL_USER_ROLE_MAP	nishant.awasthi	693	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:08.905905	\N	\N
752	CREATE_EXTERNAL_USER_ROLE_MAP	aman.singh	694	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:09.153015	\N	\N
753	CREATE_EXTERNAL_USER_ROLE_MAP	peeyush.sharma	695	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-20 12:58:09.398579	\N	\N
754	DELETE_EXTERNAL_USER_ROLE_MAP	happy	124	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-07-23 08:45:56.332172	\N	\N
755	CREATE_EXTERNAL_USER_ROLE_MAP	happy	696	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-23 08:45:56.569466	\N	\N
756	SYNC_SSO_USER_CATALOG_ROLES	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	tbiam-admin	{"type": "sso_user_role_sync", "realm": "master", "roleNames": ["tbiam-admin"]}	\N	2026-07-24 07:05:04.044386	\N	\N
757	CREATE_EXTERNAL_USER_ROLE_MAP	csread	697	{"type": "external_user_role_mapping", "roleId": 171}	\N	2026-07-27 05:48:15.614903	\N	\N
758	CREATE_EXTERNAL_USER_ROLE_MAP	guacadmin	698	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-07-29 06:34:46.663288	\N	\N
759	CREATE_EXTERNAL_USER_ROLE_MAP	guacadmin	699	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-07-29 06:34:46.663958	\N	\N
760	CREATE_EXTERNAL_USER_ROLE_MAP	pamadmin	700	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-07-29 06:48:28.396348	\N	\N
761	CREATE_EXTERNAL_USER_ROLE_MAP	Ashutosh_testuser1	701	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-07-30 06:28:03.888055	\N	\N
762	CREATE_EXTERNAL_USER_ROLE_MAP	amit.tripathi	703	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-08-03 06:28:01.976792	\N	\N
763	CREATE_EXTERNAL_USER_ROLE_MAP	chanduji	704	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-08-04 06:28:02.674369	\N	\N
764	CREATE_EXTERNAL_USER_ROLE_MAP	human	707	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-08-04 12:09:48.518514	\N	\N
766	CREATE_EXTERNAL_USER_ROLE_MAP	human	705	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-04 12:09:48.519622	\N	\N
765	CREATE_EXTERNAL_USER_ROLE_MAP	human	706	{"type": "external_user_role_mapping", "roleId": 9}	\N	2026-08-04 12:09:48.519155	\N	\N
767	CREATE_EXTERNAL_USER_ROLE_MAP	cs_read	708	{"type": "external_user_role_mapping", "roleId": 171}	\N	2026-08-05 08:49:52.615759	\N	\N
768	CREATE_EXTERNAL_USER_ROLE_MAP	pam-test-1	709	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-07 06:11:50.684625	\N	\N
769	DELETE_EXTERNAL_USER_ROLE_MAP	pam-test-1	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-07 06:17:08.518958	\N	\N
770	CREATE_EXTERNAL_USER_ROLE_MAP	pam-test-1	710	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-07 06:17:38.240606	\N	\N
771	DELETE_EXTERNAL_USER_ROLE_MAP	pam-test-1	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-07 06:21:51.749108	\N	\N
772	CREATE_EXTERNAL_USER_ROLE_MAP	pam-test-1	711	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-07 06:22:22.245084	\N	\N
773	CREATE_EXTERNAL_USER_ROLE_MAP	jyotii	712	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-18 05:13:26.776528	\N	\N
774	DELETE_EXTERNAL_USER_ROLE_MAP	jyotii	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-18 09:13:13.386407	\N	\N
775	DELETE_EXTERNAL_USER_ROLE_MAP	pam-test-1	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-18 09:13:18.784587	\N	\N
776	CREATE_EXTERNAL_USER_ROLE_MAP	pa1m	713	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-18 09:34:55.742579	\N	\N
777	CREATE_EXTERNAL_USER_ROLE_MAP	pa2m	714	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-18 10:37:36.946018	\N	\N
778	CREATE_EXTERNAL_USER_ROLE_MAP	pa3m	715	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-19 12:04:50.460929	\N	\N
779	DELETE_EXTERNAL_USER_ROLE_MAP	pa2m	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-19 12:09:57.179339	\N	\N
780	DELETE_EXTERNAL_USER_ROLE_MAP	pa3m	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-19 12:10:01.933799	\N	\N
781	CREATE_EXTERNAL_USER_ROLE_MAP	pa2m	716	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-19 12:10:25.665836	\N	\N
782	DELETE_EXTERNAL_USER_ROLE_MAP	pa2m	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-19 12:13:42.720882	\N	\N
783	CREATE_EXTERNAL_USER_ROLE_MAP	pa2m	717	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-19 12:16:24.891934	\N	\N
784	CREATE_EXTERNAL_USER_ROLE_MAP	pa3m	718	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-19 12:23:28.128128	\N	\N
785	DELETE_EXTERNAL_USER_ROLE_MAP	pa3m	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-19 12:24:55.123592	\N	\N
786	CREATE_EXTERNAL_USER_ROLE_MAP	pm3m	719	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-19 12:25:41.543938	\N	\N
787	DELETE_EXTERNAL_USER_ROLE_MAP	pm3m	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-19 12:26:52.434296	\N	\N
788	CREATE_EXTERNAL_USER_ROLE_MAP	pa3m	720	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-08-19 12:27:11.406762	\N	\N
789	DELETE_EXTERNAL_USER_ROLE_MAP	pa3m	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-08-22 06:38:49.987592	\N	\N
790	CREATE_EXTERNAL_USER_ROLE_MAP	akshit.thakur	721	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-08-23 06:28:02.712559	\N	\N
791	CREATE_EXTERNAL_USER_ROLE_MAP	shivam.test	722	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-08-27 06:28:03.172375	\N	\N
792	CREATE_EXTERNAL_USER_ROLE_MAP	bugtest	723	{"type": "external_user_role_mapping", "roleId": 13}	\N	2026-08-31 06:21:29.5855	\N	\N
793	CREATE_EXTERNAL_USER_ROLE_MAP	devendar	724	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-09-01 05:24:30.696625	\N	\N
794	CREATE_EXTERNAL_USER_ROLE_MAP	devendar	725	{"type": "external_user_role_mapping", "roleId": 52}	\N	2026-09-01 05:24:30.844069	\N	\N
795	CREATE_EXTERNAL_USER_ROLE_MAP	ansh.dwivedi	726	{"type": "external_user_role_mapping", "roleId": 124}	\N	2026-09-01 06:28:02.4436	\N	\N
796	CREATE_EXTERNAL_USER_ROLE_MAP	gta1	727	{"type": "external_user_role_mapping", "roleId": 123}	\N	2026-09-02 06:28:18.016802	\N	\N
797	DELETE_EXTERNAL_USER_ROLE_MAP	gta1	123	{"type": "external_user_role_mapping", "byPair": true}	\N	2026-09-02 09:20:16.341819	\N	\N
\.


--
-- Data for Name: rbac_roles; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.rbac_roles (id, role_name, product, status, description, created_at, updated_at) FROM stdin;
1	shashwat	[{"label": "tbueba", "value": "tbueba"}]	active	hello	2026-05-13 12:07:30.638891	2026-05-13 12:07:30.638891
2	shahs-2	[{"label": "tbpatch", "value": "tbpatch"}, {"label": "tbva", "value": "tbva"}]	active	dkljfopdsjg	2026-05-13 12:41:21.774796	2026-05-14 05:46:32.134423
72	tester222	[{"label": "tbpatch", "value": "tbpatch"}, {"label": "tbva", "value": "tbva"}]	active		2026-06-03 09:55:54.495094	2026-06-03 09:55:54.495094
6	tbsiemadmin	[{"label": "tbsiem", "value": "tbsiem"}]	active		2026-05-14 06:03:42.680317	2026-05-14 07:08:50.577817
5	shash-3	[{"label": "tbsiem", "value": "tbsiem"}, {"label": "tbva", "value": "tbva"}]	active	SOC analyst	2026-05-13 16:05:44.559718	2026-05-14 07:26:18.088022
7	role-test1	[{"label": "tbpatch", "value": "tbpatch"}, {"label": "tbva", "value": "tbva"}, {"label": "tbpam", "value": "tbpam"}]	active	wlkrjiofewiofk	2026-05-14 12:21:14.228354	2026-05-14 12:21:14.228354
9	all_tool	[{"label": "tbva", "value": "tbva"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbiam", "value": "tbiam"}]	active		2026-05-15 06:22:45.242946	2026-05-15 06:22:45.242946
10	soaradmin	[{"label": "tbsoar", "value": "tbsoar"}]	active		2026-05-15 10:32:36.067294	2026-05-15 10:32:36.067294
11	soaruser	[{"label": "tbsoar", "value": "tbsoar"}]	active		2026-05-15 10:54:58.280015	2026-05-15 10:54:58.280015
8	role-test-2	[{"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbsoar", "value": "tbsoar"}]	active	diojfqw09r09ru09we	2026-05-14 12:21:31.043213	2026-05-15 10:58:51.669845
143	tbpam-default	[{"label": "tbpam", "value": "tbpam"}]	active	Default TB PAM catalog role	2026-06-09 04:24:47.00601	2026-06-13 04:27:56.07534
123	admin	[{"label": "tbsiem", "value": "tbsiem"}, {"label": "tbiam", "value": "tbiam"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbva", "value": "tbva"}, {"label": "ai soc", "value": "ai soc"}]	active	CyberSIO platform admin	2026-06-08 13:32:09.072685	2026-09-03 09:45:22.317848
125	super_admin	[{"label": "cybersio", "value": "cybersio"}]	active	CyberSIO super admin	2026-06-08 13:32:09.072685	2026-09-03 09:45:22.317848
120	tbiam-admin	[{"label": "tbiam", "value": "tbiam"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbpam", "value": "tbpam"}]	active	TB IAM admin — /iam console	2026-06-08 13:32:09.019219	2026-09-02 10:54:19.995535
156	poll2	[{"label": "tbiam", "value": "tbiam"}, {"label": "tbnac", "value": "tbnac"}]	active		2026-06-10 11:18:08.919861	2026-06-10 11:18:08.919861
52	all	[{"label": "tbva", "value": "tbva"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbiam", "value": "tbiam"}]	active		2026-05-27 13:58:28.323253	2026-05-29 09:25:35.864697
61	tb-user	[{"label": "tbpam", "value": "tbpam"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsyslog", "value": "tbsyslog"}]	active		2026-05-27 15:05:45.097696	2026-05-30 05:14:15.114896
13	tbpamadmin	[{"label": "tbpam", "value": "tbpam"}]	active	Default TB PAM catalog role	2026-05-19 07:03:12.286529	2026-06-08 10:57:47.305235
121	tbiam-manager	[{"label": "tbiam", "value": "tbiam"}]	active	TB IAM manager — /iamuser	2026-06-08 13:32:09.025131	2026-06-08 13:32:09.025131
122	tbiam-user	[{"label": "tbiam", "value": "tbiam"}]	active	TB IAM end user — /iamuser	2026-06-08 13:32:09.030552	2026-06-08 13:32:09.030552
169	restricted_admin	[{"label": "tbnac", "value": "tbnac"}]	active	dfghkjl;'	2026-06-12 09:32:19.222992	2026-06-12 09:32:19.222992
171	read_only	[{"label": "tbnac", "value": "tbnac"}]	active	iuyhgfds	2026-06-12 09:47:55.886053	2026-06-12 09:47:55.886053
126	super_user	[{"label": "cybersio", "value": "cybersio"}]	active	CyberSIO super user	2026-06-08 13:32:09.072685	2026-09-03 09:45:22.317848
308	l2	[{"label": "tbsoar", "value": "tbsoar"}]	active		2026-07-08 06:24:27.713711	2026-07-08 06:24:27.713711
255	deployer	[{"label": "tbpatch", "value": "tbpatch"}]	active		2026-06-29 07:29:52.039727	2026-06-29 07:29:52.039727
256	approver	[{"label": "tbpatch", "value": "tbpatch"}]	active		2026-06-29 07:30:14.322673	2026-06-29 07:30:14.322673
257	tbiam-user-1	[{"label": "tbiam", "value": "tbiam"}]	active	TB IAM end user — /iamuser	2026-06-29 09:24:51.685784	2026-06-29 09:24:51.685784
124	user	[{"label": "cybersio", "value": "cybersio"}, {"label": "tbiam", "value": "tbiam"}, {"label": "tbnac", "value": "tbnac"}, {"label": "tbpam", "value": "tbpam"}, {"label": "tbpatch", "value": "tbpatch"}, {"label": "tbsiem", "value": "tbsiem"}, {"label": "tbsoar", "value": "tbsoar"}, {"label": "tbsyslog", "value": "tbsyslog"}, {"label": "tbueba", "value": "tbueba"}, {"label": "tbva", "value": "tbva"}]	active	CyberSIO platform user	2026-06-08 13:32:09.072685	2026-09-03 09:45:22.317848
\.


--
-- Data for Name: role_perms_mappings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.role_perms_mappings (role_id, perm_id, created_at) FROM stdin;
6	1	2026-05-14 07:08:50.827883
5	2	2026-05-14 07:26:18.200802
7	2	2026-05-14 12:21:14.313925
9	1	2026-05-15 06:22:45.317088
10	1	2026-05-15 10:32:36.143138
11	2	2026-05-15 10:54:58.361932
8	2	2026-05-15 10:58:51.778252
13	2	2026-05-19 07:03:12.290169
52	2	2026-05-29 09:25:35.970268
61	2	2026-05-30 05:14:15.221277
72	1	2026-06-03 09:55:54.610339
121	320	2026-06-08 13:32:09.035441
122	321	2026-06-08 13:32:09.035441
143	2	2026-06-09 04:24:47.009346
156	1	2026-06-10 11:18:08.965896
169	1	2026-06-12 09:32:19.329867
171	2	2026-06-12 09:47:55.994138
120	1	2026-06-25 05:51:55.779646
120	319	2026-06-25 05:51:55.779646
123	1	2026-06-25 08:51:09.835765
255	400	2026-06-29 07:29:52.100296
256	401	2026-06-29 07:30:14.372949
257	321	2026-06-29 09:24:51.734168
308	2	2026-07-08 06:24:27.873588
124	2	2026-07-11 07:18:28.421598
1	2	2026-09-02 10:52:23.520408
\.


--
-- Data for Name: sso_user_role_mappings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.sso_user_role_mappings (id, sso_user_id, realm, keycloak_id, username, role_id, created_at) FROM stdin;
18	f1f7f9bd-034d-439d-b08a-7f1e065a02f7	master	d10221ca-9552-42a2-b664-649ec7404ee9	jyoti.kumari	120	2026-06-24 04:11:30.082754
71	6deedfeb-19ab-4d46-8f40-b0ef979590ed	master	fdde61e9-296e-48c0-a53a-d1ccc186cdcc	tushar.aggarwal	120	2026-06-26 03:53:40.920161
10	9f509420-bd19-4522-8430-941fd72ee45a	master	4fb10df7-d322-48bc-b5ef-26e2ed7f284a	kshitij.shakya	120	2026-06-23 11:38:43.307822
11	9d6963fd-6428-4f3c-91ac-cb808fa05da9	master	1f90c1b2-32df-40dc-97ad-c5812ae196c5	tushar.aggarwal	120	2026-06-23 11:39:35.99343
96	0aaa2802-4ed0-4fe6-a407-6eab754f3fbc	master	d2172003-3c6b-4d0d-ba18-1c4c948fe11a	kshitij.shakya	120	2026-06-30 04:19:53.188418
14	7632d958-0b6f-4051-8701-b26c28b19414	master	dec2e877-414b-42bb-b026-8abf849c8687	daman.singh	120	2026-06-23 12:44:46.37377
97	e5dfb28a-b058-4abd-a03d-feb400b88139	master	80df4a99-ff65-426b-968f-adab13611c27	jyoti.kumari	120	2026-06-30 05:13:03.976854
77	7f275459-d668-4d8f-aa1d-fe21c09285bc	master	b687eb4a-ffa9-4180-8fae-624b25d49d4e	kanav.gupta	120	2026-06-29 06:21:21.707831
113	249980ce-fdf6-4aa0-bf49-e9ccebb3fcec	master	ad311b4d-dab5-4801-80ab-aa7d33ef2a2d	admin	120	2026-07-06 05:42:47.968335
40	53abf51c-354c-4008-945d-ffa79d3fca73	master	da5439ef-643a-4521-bc79-19e2cdb4b61a	anshul.saini	120	2026-06-24 09:00:18.446088
1	d9bf17d4-0790-4755-8c8d-4f21fd0d7cba	master	56c11eb6-a355-4328-89b5-208cfb12ce87	admin	120	2026-06-23 10:25:04.73874
90	6fe5be9b-91db-4003-abc7-20fbe71413b1	adaptive	c9e355ff-9399-411e-a520-a8fdb75841eb	admin	120	2026-06-29 09:18:02.043945
92	0c464481-8323-4634-9c00-b3457d21ea41	adaptive	6cca83c5-1904-40d8-beac-c180bf036364	oggyuser	257	2026-06-29 09:24:51.740263
101	1cfb81ae-1f35-4558-ae11-65fb5b1d655e	master	d6392ac4-6468-4054-9d7d-b46221ef0b25	jack	257	2026-06-30 09:33:54.682591
\.


--
-- Name: casbin_abac_rule_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.casbin_abac_rule_id_seq', 1, false);


--
-- Name: casbin_rule_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.casbin_rule_id_seq', 82, true);


--
-- Name: external_user_role_mappings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.external_user_role_mappings_id_seq', 727, true);


--
-- Name: permissions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.permissions_id_seq', 906, true);


--
-- Name: rbac_audit_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.rbac_audit_log_id_seq', 797, true);


--
-- Name: roles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.roles_id_seq', 613, true);


--
-- Name: sso_user_role_mappings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.sso_user_role_mappings_id_seq', 130, true);


--
-- Name: casbin_abac_rule casbin_abac_rule_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.casbin_abac_rule
    ADD CONSTRAINT casbin_abac_rule_pkey PRIMARY KEY (id);


--
-- Name: casbin_rule casbin_rule_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.casbin_rule
    ADD CONSTRAINT casbin_rule_pkey PRIMARY KEY (id);


--
-- Name: external_user_role_mappings external_user_role_mappings_external_user_id_role_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.external_user_role_mappings
    ADD CONSTRAINT external_user_role_mappings_external_user_id_role_id_key UNIQUE (external_user_id, role_id);


--
-- Name: external_user_role_mappings external_user_role_mappings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.external_user_role_mappings
    ADD CONSTRAINT external_user_role_mappings_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_permission_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_permission_name_key UNIQUE (permission_name);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);


--
-- Name: rbac_audit_log rbac_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rbac_audit_log
    ADD CONSTRAINT rbac_audit_log_pkey PRIMARY KEY (id);


--
-- Name: role_perms_mappings role_perms_mappings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_perms_mappings
    ADD CONSTRAINT role_perms_mappings_pkey PRIMARY KEY (role_id, perm_id);


--
-- Name: rbac_roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rbac_roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: rbac_roles roles_role_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rbac_roles
    ADD CONSTRAINT roles_role_name_key UNIQUE (role_name);


--
-- Name: sso_user_role_mappings sso_user_role_mappings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sso_user_role_mappings
    ADD CONSTRAINT sso_user_role_mappings_pkey PRIMARY KEY (id);


--
-- Name: sso_user_role_mappings sso_user_role_mappings_realm_sso_user_id_role_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sso_user_role_mappings
    ADD CONSTRAINT sso_user_role_mappings_realm_sso_user_id_role_id_key UNIQUE (realm, sso_user_id, role_id);


--
-- Name: idx_casbin_abac_rule_ptype; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_casbin_abac_rule_ptype ON public.casbin_abac_rule USING btree (ptype);


--
-- Name: idx_casbin_abac_rule_v0; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_casbin_abac_rule_v0 ON public.casbin_abac_rule USING btree (v0);


--
-- Name: idx_casbin_rule_ptype; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_casbin_rule_ptype ON public.casbin_rule USING btree (ptype);


--
-- Name: idx_casbin_rule_ptype_v0; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_casbin_rule_ptype_v0 ON public.casbin_rule USING btree (ptype, v0);


--
-- Name: idx_casbin_rule_v0; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_casbin_rule_v0 ON public.casbin_rule USING btree (v0);


--
-- Name: idx_casbin_rule_v1; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_casbin_rule_v1 ON public.casbin_rule USING btree (v1);


--
-- Name: idx_external_user_role_external_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_external_user_role_external_id ON public.external_user_role_mappings USING btree (external_user_id);


--
-- Name: idx_external_user_role_role_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_external_user_role_role_id ON public.external_user_role_mappings USING btree (role_id);


--
-- Name: idx_rbac_audit_log_performed_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rbac_audit_log_performed_at ON public.rbac_audit_log USING btree (performed_at);


--
-- Name: idx_rbac_audit_log_subject; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rbac_audit_log_subject ON public.rbac_audit_log USING btree (subject);


--
-- Name: idx_role_perms_mappings_perm_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_role_perms_mappings_perm_id ON public.role_perms_mappings USING btree (perm_id);


--
-- Name: idx_roles_product; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_roles_product ON public.rbac_roles USING gin (product);


--
-- Name: idx_roles_role_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_roles_role_name ON public.rbac_roles USING btree (role_name);


--
-- Name: idx_roles_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_roles_status ON public.rbac_roles USING btree (status);


--
-- Name: idx_sso_user_role_mappings_realm; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sso_user_role_mappings_realm ON public.sso_user_role_mappings USING btree (realm);


--
-- Name: idx_sso_user_role_mappings_sso_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sso_user_role_mappings_sso_user ON public.sso_user_role_mappings USING btree (sso_user_id);


--
-- Name: external_user_role_mappings external_user_role_mappings_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.external_user_role_mappings
    ADD CONSTRAINT external_user_role_mappings_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.rbac_roles(id) ON DELETE CASCADE;


--
-- Name: role_perms_mappings role_perms_mappings_perm_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_perms_mappings
    ADD CONSTRAINT role_perms_mappings_perm_id_fkey FOREIGN KEY (perm_id) REFERENCES public.permissions(id) ON DELETE CASCADE;


--
-- Name: role_perms_mappings role_perms_mappings_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_perms_mappings
    ADD CONSTRAINT role_perms_mappings_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.rbac_roles(id) ON DELETE CASCADE;


--
-- Name: sso_user_role_mappings sso_user_role_mappings_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sso_user_role_mappings
    ADD CONSTRAINT sso_user_role_mappings_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.rbac_roles(id) ON DELETE CASCADE;


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: postgres
--

REVOKE USAGE ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO PUBLIC;


--
-- PostgreSQL database dump complete
--

\unrestrict ZYaQ5vUeVx1lxlp4YR3ZMqIUas9vfwepPggZWJdoA77UJ0OlDhOS0eFfRKyVtSn

