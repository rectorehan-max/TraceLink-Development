--
-- PostgreSQL database dump
--

\restrict 7Cm68pui6yjTXDQUOTXIbAXOSN2Swg2UjbfXCmqX7decxpFVS4yr8rtZWVM50pR

-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: AccountStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AccountStatus" AS ENUM (
    'ACTIVE',
    'ARCHIVED',
    'SUSPENDED',
    'DELETED'
);


--
-- Name: AiContentQuality; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AiContentQuality" AS ENUM (
    'GOOD',
    'FAIR',
    'POOR'
);


--
-- Name: AiEvaluationStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AiEvaluationStatus" AS ENUM (
    'COMPLETED',
    'FAILED'
);


--
-- Name: AiKeywordAlignment; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AiKeywordAlignment" AS ENUM (
    'ALIGNED',
    'PARTIAL',
    'NOT_ALIGNED'
);


--
-- Name: AiRelevance; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AiRelevance" AS ENUM (
    'RELEVANT',
    'PARTIAL',
    'IRRELEVANT'
);


--
-- Name: AiSpamSignals; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AiSpamSignals" AS ENUM (
    'PRESENT',
    'ABSENT'
);


--
-- Name: BatchStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."BatchStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'COMPLETED',
    'FAILED'
);


--
-- Name: CacheStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."CacheStatus" AS ENUM (
    'FRESH',
    'STALE'
);


--
-- Name: InternalRole; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."InternalRole" AS ENUM (
    'USER',
    'SUPPORT',
    'ADMIN',
    'OPERATOR'
);


--
-- Name: ManualReviewDecision; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ManualReviewDecision" AS ENUM (
    'CONFIRMED',
    'OVERRIDDEN'
);


--
-- Name: ReviewAssignmentCancellation; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReviewAssignmentCancellation" AS ENUM (
    'CANCELLED_BY_MANAGER',
    'REASSIGNED',
    'MEMBER_REMOVED',
    'ASSIGNEE_INELIGIBLE',
    'LEGACY_INELIGIBLE',
    'ASSIGNEE_BECAME_OWNER'
);


--
-- Name: ReviewAssignmentStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ReviewAssignmentStatus" AS ENUM (
    'OPEN',
    'COMPLETED',
    'CANCELLED'
);


--
-- Name: ScanStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."ScanStatus" AS ENUM (
    'QUEUED',
    'PROCESSING',
    'COMPLETED',
    'FAILED'
);


--
-- Name: SupportTicketStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SupportTicketStatus" AS ENUM (
    'OPEN',
    'ASSIGNED',
    'RESOLVED'
);


--
-- Name: TicketSeverity; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TicketSeverity" AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH',
    'CRITICAL'
);


--
-- Name: UrlInputStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."UrlInputStatus" AS ENUM (
    'VALID',
    'INVALID',
    'DUPLICATE'
);


--
-- Name: WorkspaceRole; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."WorkspaceRole" AS ENUM (
    'OWNER',
    'ADMIN',
    'MEMBER'
);


--
-- Name: WorkspaceStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."WorkspaceStatus" AS ENUM (
    'ACTIVE',
    'ARCHIVED'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: _prisma_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);


--
-- Name: account_session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.account_session (
    account_session_id integer NOT NULL,
    user_id integer NOT NULL,
    token_hash character varying(64) NOT NULL,
    expires_at timestamp(3) without time zone NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: account_session_account_session_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.account_session_account_session_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: account_session_account_session_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.account_session_account_session_id_seq OWNED BY public.account_session.account_session_id;


--
-- Name: ai_evaluation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_evaluation (
    ai_evaluation_id integer NOT NULL,
    page_analysis_id integer NOT NULL,
    target_keyword text NOT NULL,
    evaluation_status public."AiEvaluationStatus" NOT NULL,
    provider text NOT NULL,
    model text NOT NULL,
    relevance public."AiRelevance",
    quality public."AiContentQuality",
    keyword_alignment public."AiKeywordAlignment",
    spam_signals public."AiSpamSignals",
    explanation text,
    recommendation text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: ai_evaluation_ai_evaluation_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ai_evaluation_ai_evaluation_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ai_evaluation_ai_evaluation_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ai_evaluation_ai_evaluation_id_seq OWNED BY public.ai_evaluation.ai_evaluation_id;


--
-- Name: cache_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cache_record (
    cache_record_id integer NOT NULL,
    scope_key character varying(32) NOT NULL,
    workspace_id integer,
    owner_user_id integer,
    url_fingerprint character varying(64) NOT NULL,
    normalized_url text NOT NULL,
    scan_result_id integer NOT NULL,
    cache_status public."CacheStatus" DEFAULT 'FRESH'::public."CacheStatus" NOT NULL,
    checked_at timestamp(3) without time zone NOT NULL,
    expires_at timestamp(3) without time zone NOT NULL,
    stale_reason character varying(100),
    marked_stale_by_user_id integer,
    marked_stale_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: cache_record_cache_record_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.cache_record_cache_record_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: cache_record_cache_record_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.cache_record_cache_record_id_seq OWNED BY public.cache_record.cache_record_id;


--
-- Name: manual_review; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.manual_review (
    manual_review_id integer NOT NULL,
    scan_result_id integer NOT NULL,
    reviewer_user_id integer NOT NULL,
    decision public."ManualReviewDecision" NOT NULL,
    reason character varying(1000) NOT NULL,
    override_status character varying(50),
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: manual_review_manual_review_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.manual_review_manual_review_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: manual_review_manual_review_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.manual_review_manual_review_id_seq OWNED BY public.manual_review.manual_review_id;


--
-- Name: page_analysis; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.page_analysis (
    page_analysis_id integer NOT NULL,
    scan_result_id integer NOT NULL,
    analysis_status character varying(50) NOT NULL,
    title text,
    meta_description text,
    headings jsonb,
    link_count integer,
    form_count integer,
    text_excerpt text,
    content_fingerprint character varying(64),
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: page_analysis_page_analysis_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.page_analysis_page_analysis_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: page_analysis_page_analysis_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.page_analysis_page_analysis_id_seq OWNED BY public.page_analysis.page_analysis_id;


--
-- Name: password_reset_token; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_reset_token (
    password_reset_id integer NOT NULL,
    user_id integer NOT NULL,
    token_hash character varying(64) NOT NULL,
    expires_at timestamp(3) without time zone NOT NULL,
    used_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: password_reset_token_password_reset_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.password_reset_token_password_reset_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: password_reset_token_password_reset_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.password_reset_token_password_reset_id_seq OWNED BY public.password_reset_token.password_reset_id;


--
-- Name: review_assignment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.review_assignment (
    review_assignment_id integer NOT NULL,
    scan_result_id integer NOT NULL,
    assignee_user_id integer NOT NULL,
    assigned_by_user_id integer NOT NULL,
    assigned_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    status public."ReviewAssignmentStatus" DEFAULT 'OPEN'::public."ReviewAssignmentStatus" NOT NULL,
    resolved_at timestamp(3) without time zone,
    cancellation_reason public."ReviewAssignmentCancellation",
    resolved_by_user_id integer,
    completed_review_id integer,
    CONSTRAINT review_assignment_resolution_check CHECK ((((status = 'OPEN'::public."ReviewAssignmentStatus") AND (resolved_at IS NULL) AND (cancellation_reason IS NULL) AND (resolved_by_user_id IS NULL) AND (completed_review_id IS NULL)) OR ((status = 'COMPLETED'::public."ReviewAssignmentStatus") AND (resolved_at IS NOT NULL) AND (cancellation_reason IS NULL) AND (resolved_by_user_id IS NOT NULL) AND (resolved_by_user_id = assignee_user_id) AND (completed_review_id IS NOT NULL)) OR ((status = 'CANCELLED'::public."ReviewAssignmentStatus") AND (resolved_at IS NOT NULL) AND (cancellation_reason IS NOT NULL) AND (completed_review_id IS NULL))))
);


--
-- Name: review_assignment_review_assignment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.review_assignment_review_assignment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: review_assignment_review_assignment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.review_assignment_review_assignment_id_seq OWNED BY public.review_assignment.review_assignment_id;


--
-- Name: scan_job; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.scan_job (
    scan_job_id integer NOT NULL,
    url_batch_id integer NOT NULL,
    initiated_by_user_id integer NOT NULL,
    scan_status public."ScanStatus" DEFAULT 'QUEUED'::public."ScanStatus" NOT NULL,
    total_urls integer NOT NULL,
    processed_count integer DEFAULT 0 NOT NULL,
    success_count integer DEFAULT 0 NOT NULL,
    failed_count integer DEFAULT 0 NOT NULL,
    started_at timestamp(3) without time zone,
    completed_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL,
    retry_of_job_id integer,
    selected_url_ids integer[] DEFAULT ARRAY[]::integer[] NOT NULL,
    revalidation_depth integer DEFAULT 0 NOT NULL
);


--
-- Name: scan_job_scan_job_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.scan_job_scan_job_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: scan_job_scan_job_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.scan_job_scan_job_id_seq OWNED BY public.scan_job.scan_job_id;


--
-- Name: scan_result; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.scan_result (
    scan_result_id integer NOT NULL,
    scan_job_id integer NOT NULL,
    url_id integer NOT NULL,
    technical_status character varying(50),
    http_status_code integer,
    final_url text,
    redirect_count integer DEFAULT 0 NOT NULL,
    failure_type character varying(100),
    failure_detail text,
    response_time_ms integer,
    content_type character varying(120),
    checked_at timestamp(3) without time zone,
    cache_hit boolean DEFAULT false NOT NULL
);


--
-- Name: scan_result_scan_result_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.scan_result_scan_result_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: scan_result_scan_result_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.scan_result_scan_result_id_seq OWNED BY public.scan_result.scan_result_id;


--
-- Name: support_ticket; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.support_ticket (
    support_ticket_id integer NOT NULL,
    requester_user_id integer NOT NULL,
    assignee_user_id integer,
    subject character varying(150) NOT NULL,
    description character varying(4000) NOT NULL,
    status public."SupportTicketStatus" DEFAULT 'OPEN'::public."SupportTicketStatus" NOT NULL,
    resolution character varying(4000),
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL,
    resolved_at timestamp(3) without time zone,
    escalated_at timestamp(3) without time zone,
    escalated_by_user_id integer,
    escalated_to_role public."InternalRole",
    escalation_note character varying(2000),
    issue_type character varying(40) DEFAULT 'OTHER'::character varying NOT NULL,
    severity public."TicketSeverity" DEFAULT 'MEDIUM'::public."TicketSeverity" NOT NULL,
    workspace_id integer,
    operator_handoff_note character varying(2000),
    operator_handoff_by_user_id integer,
    operator_handoff_at timestamp(3) without time zone,
    direct_request_key uuid,
    legacy_rerouted_at timestamp(3) without time zone,
    legacy_reroute_reason character varying(80),
    CONSTRAINT support_ticket_direct_escalation_check CHECK (((direct_request_key IS NULL) OR ((NOT (escalated_to_role IS DISTINCT FROM 'ADMIN'::public."InternalRole")) AND (NOT (escalated_by_user_id IS DISTINCT FROM requester_user_id)) AND (escalation_note IS NOT NULL) AND (escalated_at IS NOT NULL)))),
    CONSTRAINT support_ticket_legacy_reroute_check CHECK ((((legacy_rerouted_at IS NULL) AND (legacy_reroute_reason IS NULL)) OR ((legacy_rerouted_at IS NOT NULL) AND (NOT ((legacy_reroute_reason)::text IS DISTINCT FROM 'SYSTEM_OPERATOR_TO_ADMIN_ALIGNMENT'::text)) AND (NOT (escalated_to_role IS DISTINCT FROM 'ADMIN'::public."InternalRole"))))),
    CONSTRAINT support_ticket_no_active_operator_escalation CHECK (((escalated_to_role IS DISTINCT FROM 'OPERATOR'::public."InternalRole") OR (status = 'RESOLVED'::public."SupportTicketStatus"))),
    CONSTRAINT support_ticket_operator_handoff_state_check CHECK ((((operator_handoff_note IS NULL) AND (operator_handoff_by_user_id IS NULL) AND (operator_handoff_at IS NULL)) OR ((operator_handoff_note IS NOT NULL) AND (operator_handoff_by_user_id IS NOT NULL) AND (operator_handoff_at IS NOT NULL) AND (NOT (escalated_to_role IS DISTINCT FROM 'ADMIN'::public."InternalRole")))))
);


--
-- Name: support_ticket_support_ticket_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.support_ticket_support_ticket_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: support_ticket_support_ticket_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.support_ticket_support_ticket_id_seq OWNED BY public.support_ticket.support_ticket_id;


--
-- Name: url; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.url (
    url_id integer NOT NULL,
    url_batch_id integer NOT NULL,
    duplicate_of_url_id integer,
    source_row_number integer NOT NULL,
    original_url text NOT NULL,
    normalized_url text,
    url_fingerprint character varying(64),
    input_status public."UrlInputStatus" NOT NULL,
    invalid_reason character varying(255),
    is_processable boolean DEFAULT false NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: url_batch; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.url_batch (
    url_batch_id integer NOT NULL,
    uploaded_by_user_id integer NOT NULL,
    batch_name character varying(150) NOT NULL,
    source_filename character varying(255) NOT NULL,
    source_file_type character varying(20) NOT NULL,
    total_rows integer DEFAULT 0 NOT NULL,
    valid_count integer DEFAULT 0 NOT NULL,
    invalid_count integer DEFAULT 0 NOT NULL,
    duplicate_count integer DEFAULT 0 NOT NULL,
    batch_status public."BatchStatus" DEFAULT 'PENDING'::public."BatchStatus" NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL,
    workspace_id integer,
    target_keyword character varying(250)
);


--
-- Name: url_batch_url_batch_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.url_batch_url_batch_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: url_batch_url_batch_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.url_batch_url_batch_id_seq OWNED BY public.url_batch.url_batch_id;


--
-- Name: url_url_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.url_url_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: url_url_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.url_url_id_seq OWNED BY public.url.url_id;


--
-- Name: user; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."user" (
    user_id integer NOT NULL,
    full_name character varying(150) NOT NULL,
    email character varying(255) NOT NULL,
    password_hash character varying(255) NOT NULL,
    account_status public."AccountStatus" DEFAULT 'ACTIVE'::public."AccountStatus" NOT NULL,
    email_verified_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL,
    internal_role public."InternalRole" DEFAULT 'USER'::public."InternalRole" NOT NULL,
    status_changed_at timestamp(3) without time zone
);


--
-- Name: user_user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_user_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_user_id_seq OWNED BY public."user".user_id;


--
-- Name: workspace; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace (
    workspace_id integer NOT NULL,
    name character varying(150) NOT NULL,
    created_by_user_id integer NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    archived_at timestamp(3) without time zone,
    description character varying(1000),
    team_name character varying(150),
    updated_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    workspace_status public."WorkspaceStatus" DEFAULT 'ACTIVE'::public."WorkspaceStatus" NOT NULL,
    member_can_submit_scans boolean DEFAULT true NOT NULL,
    member_can_refresh_scans boolean DEFAULT true NOT NULL,
    member_can_review boolean DEFAULT true NOT NULL,
    member_can_export boolean DEFAULT true NOT NULL
);


--
-- Name: workspace_invite; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace_invite (
    workspace_invite_id integer NOT NULL,
    workspace_id integer NOT NULL,
    invitee_user_id integer NOT NULL,
    token_hash character varying(64) NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp(3) without time zone NOT NULL,
    accepted_at timestamp(3) without time zone,
    revoked_at timestamp(3) without time zone,
    invitee_email character varying(255) NOT NULL
);


--
-- Name: workspace_invite_workspace_invite_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.workspace_invite_workspace_invite_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: workspace_invite_workspace_invite_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.workspace_invite_workspace_invite_id_seq OWNED BY public.workspace_invite.workspace_invite_id;


--
-- Name: workspace_member; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace_member (
    workspace_id integer NOT NULL,
    user_id integer NOT NULL,
    role public."WorkspaceRole" NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: workspace_workspace_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.workspace_workspace_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: workspace_workspace_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.workspace_workspace_id_seq OWNED BY public.workspace.workspace_id;


--
-- Name: account_session account_session_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_session ALTER COLUMN account_session_id SET DEFAULT nextval('public.account_session_account_session_id_seq'::regclass);


--
-- Name: ai_evaluation ai_evaluation_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_evaluation ALTER COLUMN ai_evaluation_id SET DEFAULT nextval('public.ai_evaluation_ai_evaluation_id_seq'::regclass);


--
-- Name: cache_record cache_record_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cache_record ALTER COLUMN cache_record_id SET DEFAULT nextval('public.cache_record_cache_record_id_seq'::regclass);


--
-- Name: manual_review manual_review_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manual_review ALTER COLUMN manual_review_id SET DEFAULT nextval('public.manual_review_manual_review_id_seq'::regclass);


--
-- Name: page_analysis page_analysis_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.page_analysis ALTER COLUMN page_analysis_id SET DEFAULT nextval('public.page_analysis_page_analysis_id_seq'::regclass);


--
-- Name: password_reset_token password_reset_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_token ALTER COLUMN password_reset_id SET DEFAULT nextval('public.password_reset_token_password_reset_id_seq'::regclass);


--
-- Name: review_assignment review_assignment_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_assignment ALTER COLUMN review_assignment_id SET DEFAULT nextval('public.review_assignment_review_assignment_id_seq'::regclass);


--
-- Name: scan_job scan_job_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_job ALTER COLUMN scan_job_id SET DEFAULT nextval('public.scan_job_scan_job_id_seq'::regclass);


--
-- Name: scan_result scan_result_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_result ALTER COLUMN scan_result_id SET DEFAULT nextval('public.scan_result_scan_result_id_seq'::regclass);


--
-- Name: support_ticket support_ticket_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket ALTER COLUMN support_ticket_id SET DEFAULT nextval('public.support_ticket_support_ticket_id_seq'::regclass);


--
-- Name: url url_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.url ALTER COLUMN url_id SET DEFAULT nextval('public.url_url_id_seq'::regclass);


--
-- Name: url_batch url_batch_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.url_batch ALTER COLUMN url_batch_id SET DEFAULT nextval('public.url_batch_url_batch_id_seq'::regclass);


--
-- Name: user user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."user" ALTER COLUMN user_id SET DEFAULT nextval('public.user_user_id_seq'::regclass);


--
-- Name: workspace workspace_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace ALTER COLUMN workspace_id SET DEFAULT nextval('public.workspace_workspace_id_seq'::regclass);


--
-- Name: workspace_invite workspace_invite_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_invite ALTER COLUMN workspace_invite_id SET DEFAULT nextval('public.workspace_invite_workspace_invite_id_seq'::regclass);


--
-- Name: _prisma_migrations _prisma_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);


--
-- Name: account_session account_session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_session
    ADD CONSTRAINT account_session_pkey PRIMARY KEY (account_session_id);


--
-- Name: ai_evaluation ai_evaluation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_evaluation
    ADD CONSTRAINT ai_evaluation_pkey PRIMARY KEY (ai_evaluation_id);


--
-- Name: cache_record cache_record_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cache_record
    ADD CONSTRAINT cache_record_pkey PRIMARY KEY (cache_record_id);


--
-- Name: manual_review manual_review_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manual_review
    ADD CONSTRAINT manual_review_pkey PRIMARY KEY (manual_review_id);


--
-- Name: page_analysis page_analysis_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.page_analysis
    ADD CONSTRAINT page_analysis_pkey PRIMARY KEY (page_analysis_id);


--
-- Name: password_reset_token password_reset_token_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_token
    ADD CONSTRAINT password_reset_token_pkey PRIMARY KEY (password_reset_id);


--
-- Name: review_assignment review_assignment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_assignment
    ADD CONSTRAINT review_assignment_pkey PRIMARY KEY (review_assignment_id);


--
-- Name: scan_job scan_job_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_job
    ADD CONSTRAINT scan_job_pkey PRIMARY KEY (scan_job_id);


--
-- Name: scan_result scan_result_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_result
    ADD CONSTRAINT scan_result_pkey PRIMARY KEY (scan_result_id);


--
-- Name: support_ticket support_ticket_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket
    ADD CONSTRAINT support_ticket_pkey PRIMARY KEY (support_ticket_id);


--
-- Name: url_batch url_batch_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.url_batch
    ADD CONSTRAINT url_batch_pkey PRIMARY KEY (url_batch_id);


--
-- Name: url url_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.url
    ADD CONSTRAINT url_pkey PRIMARY KEY (url_id);


--
-- Name: user user_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_pkey PRIMARY KEY (user_id);


--
-- Name: workspace_invite workspace_invite_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_invite
    ADD CONSTRAINT workspace_invite_pkey PRIMARY KEY (workspace_invite_id);


--
-- Name: workspace_member workspace_member_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_member
    ADD CONSTRAINT workspace_member_pkey PRIMARY KEY (workspace_id, user_id);


--
-- Name: workspace workspace_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace
    ADD CONSTRAINT workspace_pkey PRIMARY KEY (workspace_id);


--
-- Name: account_session_token_hash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX account_session_token_hash_key ON public.account_session USING btree (token_hash);


--
-- Name: account_session_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX account_session_user_id_idx ON public.account_session USING btree (user_id);


--
-- Name: ai_evaluation_page_analysis_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ai_evaluation_page_analysis_id_key ON public.ai_evaluation USING btree (page_analysis_id);


--
-- Name: cache_record_owner_user_id_cache_status_expires_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX cache_record_owner_user_id_cache_status_expires_at_idx ON public.cache_record USING btree (owner_user_id, cache_status, expires_at);


--
-- Name: cache_record_scan_result_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX cache_record_scan_result_id_key ON public.cache_record USING btree (scan_result_id);


--
-- Name: cache_record_scope_key_url_fingerprint_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX cache_record_scope_key_url_fingerprint_key ON public.cache_record USING btree (scope_key, url_fingerprint);


--
-- Name: cache_record_workspace_id_cache_status_expires_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX cache_record_workspace_id_cache_status_expires_at_idx ON public.cache_record USING btree (workspace_id, cache_status, expires_at);


--
-- Name: manual_review_completion_identity_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX manual_review_completion_identity_key ON public.manual_review USING btree (manual_review_id, scan_result_id, reviewer_user_id);


--
-- Name: manual_review_reviewer_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX manual_review_reviewer_user_id_idx ON public.manual_review USING btree (reviewer_user_id);


--
-- Name: manual_review_scan_result_id_manual_review_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX manual_review_scan_result_id_manual_review_id_idx ON public.manual_review USING btree (scan_result_id, manual_review_id);


--
-- Name: page_analysis_scan_result_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX page_analysis_scan_result_id_key ON public.page_analysis USING btree (scan_result_id);


--
-- Name: password_reset_token_token_hash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX password_reset_token_token_hash_key ON public.password_reset_token USING btree (token_hash);


--
-- Name: password_reset_token_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX password_reset_token_user_id_idx ON public.password_reset_token USING btree (user_id);


--
-- Name: review_assignment_assignee_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX review_assignment_assignee_user_id_idx ON public.review_assignment USING btree (assignee_user_id);


--
-- Name: review_assignment_open_result_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX review_assignment_open_result_key ON public.review_assignment USING btree (scan_result_id) WHERE (status = 'OPEN'::public."ReviewAssignmentStatus");


--
-- Name: review_assignment_review_identity_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX review_assignment_review_identity_key ON public.review_assignment USING btree (completed_review_id, scan_result_id, assignee_user_id);


--
-- Name: review_assignment_scan_result_id_review_assignment_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX review_assignment_scan_result_id_review_assignment_id_idx ON public.review_assignment USING btree (scan_result_id, review_assignment_id);


--
-- Name: scan_job_initiated_by_user_id_scan_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX scan_job_initiated_by_user_id_scan_status_idx ON public.scan_job USING btree (initiated_by_user_id, scan_status);


--
-- Name: scan_job_retry_of_job_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX scan_job_retry_of_job_id_key ON public.scan_job USING btree (retry_of_job_id);


--
-- Name: scan_job_url_batch_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX scan_job_url_batch_id_idx ON public.scan_job USING btree (url_batch_id);


--
-- Name: scan_result_scan_job_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX scan_result_scan_job_id_idx ON public.scan_result USING btree (scan_job_id);


--
-- Name: scan_result_url_id_checked_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX scan_result_url_id_checked_at_idx ON public.scan_result USING btree (url_id, checked_at);


--
-- Name: scan_result_url_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX scan_result_url_id_idx ON public.scan_result USING btree (url_id);


--
-- Name: support_ticket_assignee_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_ticket_assignee_user_id_idx ON public.support_ticket USING btree (assignee_user_id);


--
-- Name: support_ticket_escalated_to_role_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_ticket_escalated_to_role_status_idx ON public.support_ticket USING btree (escalated_to_role, status);


--
-- Name: support_ticket_requester_direct_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX support_ticket_requester_direct_key ON public.support_ticket USING btree (requester_user_id, direct_request_key);


--
-- Name: support_ticket_requester_user_id_support_ticket_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX support_ticket_requester_user_id_support_ticket_id_idx ON public.support_ticket USING btree (requester_user_id, support_ticket_id);


--
-- Name: url_batch_uploaded_by_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX url_batch_uploaded_by_user_id_idx ON public.url_batch USING btree (uploaded_by_user_id);


--
-- Name: url_batch_workspace_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX url_batch_workspace_id_idx ON public.url_batch USING btree (workspace_id);


--
-- Name: url_url_batch_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX url_url_batch_id_idx ON public.url USING btree (url_batch_id);


--
-- Name: url_url_fingerprint_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX url_url_fingerprint_idx ON public.url USING btree (url_fingerprint);


--
-- Name: user_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX user_email_key ON public."user" USING btree (email);


--
-- Name: user_internal_role_account_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_internal_role_account_status_idx ON public."user" USING btree (internal_role, account_status);


--
-- Name: workspace_created_by_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workspace_created_by_user_id_idx ON public.workspace USING btree (created_by_user_id);


--
-- Name: workspace_invite_invitee_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workspace_invite_invitee_user_id_idx ON public.workspace_invite USING btree (invitee_user_id);


--
-- Name: workspace_invite_token_hash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX workspace_invite_token_hash_key ON public.workspace_invite USING btree (token_hash);


--
-- Name: workspace_invite_workspace_id_invitee_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workspace_invite_workspace_id_invitee_user_id_idx ON public.workspace_invite USING btree (workspace_id, invitee_user_id);


--
-- Name: workspace_member_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workspace_member_user_id_idx ON public.workspace_member USING btree (user_id);


--
-- Name: account_session account_session_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_session
    ADD CONSTRAINT account_session_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ai_evaluation ai_evaluation_page_analysis_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_evaluation
    ADD CONSTRAINT ai_evaluation_page_analysis_id_fkey FOREIGN KEY (page_analysis_id) REFERENCES public.page_analysis(page_analysis_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: cache_record cache_record_marked_stale_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cache_record
    ADD CONSTRAINT cache_record_marked_stale_by_user_id_fkey FOREIGN KEY (marked_stale_by_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: cache_record cache_record_owner_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cache_record
    ADD CONSTRAINT cache_record_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: cache_record cache_record_scan_result_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cache_record
    ADD CONSTRAINT cache_record_scan_result_id_fkey FOREIGN KEY (scan_result_id) REFERENCES public.scan_result(scan_result_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: cache_record cache_record_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cache_record
    ADD CONSTRAINT cache_record_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspace(workspace_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: manual_review manual_review_reviewer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manual_review
    ADD CONSTRAINT manual_review_reviewer_user_id_fkey FOREIGN KEY (reviewer_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: manual_review manual_review_scan_result_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manual_review
    ADD CONSTRAINT manual_review_scan_result_id_fkey FOREIGN KEY (scan_result_id) REFERENCES public.scan_result(scan_result_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: page_analysis page_analysis_scan_result_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.page_analysis
    ADD CONSTRAINT page_analysis_scan_result_id_fkey FOREIGN KEY (scan_result_id) REFERENCES public.scan_result(scan_result_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: password_reset_token password_reset_token_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_token
    ADD CONSTRAINT password_reset_token_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: review_assignment review_assignment_assigned_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_assignment
    ADD CONSTRAINT review_assignment_assigned_by_user_id_fkey FOREIGN KEY (assigned_by_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: review_assignment review_assignment_assignee_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_assignment
    ADD CONSTRAINT review_assignment_assignee_user_id_fkey FOREIGN KEY (assignee_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: review_assignment review_assignment_completion_identity_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_assignment
    ADD CONSTRAINT review_assignment_completion_identity_fkey FOREIGN KEY (completed_review_id, scan_result_id, assignee_user_id) REFERENCES public.manual_review(manual_review_id, scan_result_id, reviewer_user_id) ON UPDATE CASCADE;


--
-- Name: review_assignment review_assignment_resolved_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_assignment
    ADD CONSTRAINT review_assignment_resolved_by_user_id_fkey FOREIGN KEY (resolved_by_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: review_assignment review_assignment_scan_result_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_assignment
    ADD CONSTRAINT review_assignment_scan_result_id_fkey FOREIGN KEY (scan_result_id) REFERENCES public.scan_result(scan_result_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: scan_job scan_job_initiated_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_job
    ADD CONSTRAINT scan_job_initiated_by_user_id_fkey FOREIGN KEY (initiated_by_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: scan_job scan_job_retry_of_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_job
    ADD CONSTRAINT scan_job_retry_of_job_id_fkey FOREIGN KEY (retry_of_job_id) REFERENCES public.scan_job(scan_job_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: scan_job scan_job_url_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_job
    ADD CONSTRAINT scan_job_url_batch_id_fkey FOREIGN KEY (url_batch_id) REFERENCES public.url_batch(url_batch_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: scan_result scan_result_scan_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_result
    ADD CONSTRAINT scan_result_scan_job_id_fkey FOREIGN KEY (scan_job_id) REFERENCES public.scan_job(scan_job_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: scan_result scan_result_url_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scan_result
    ADD CONSTRAINT scan_result_url_id_fkey FOREIGN KEY (url_id) REFERENCES public.url(url_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: support_ticket support_ticket_assignee_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket
    ADD CONSTRAINT support_ticket_assignee_user_id_fkey FOREIGN KEY (assignee_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: support_ticket support_ticket_escalated_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket
    ADD CONSTRAINT support_ticket_escalated_by_user_id_fkey FOREIGN KEY (escalated_by_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: support_ticket support_ticket_operator_handoff_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket
    ADD CONSTRAINT support_ticket_operator_handoff_by_user_id_fkey FOREIGN KEY (operator_handoff_by_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: support_ticket support_ticket_requester_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket
    ADD CONSTRAINT support_ticket_requester_user_id_fkey FOREIGN KEY (requester_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: support_ticket support_ticket_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.support_ticket
    ADD CONSTRAINT support_ticket_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspace(workspace_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: url_batch url_batch_uploaded_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.url_batch
    ADD CONSTRAINT url_batch_uploaded_by_user_id_fkey FOREIGN KEY (uploaded_by_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: url_batch url_batch_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.url_batch
    ADD CONSTRAINT url_batch_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspace(workspace_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: url url_duplicate_of_url_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.url
    ADD CONSTRAINT url_duplicate_of_url_id_fkey FOREIGN KEY (duplicate_of_url_id) REFERENCES public.url(url_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: url url_url_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.url
    ADD CONSTRAINT url_url_batch_id_fkey FOREIGN KEY (url_batch_id) REFERENCES public.url_batch(url_batch_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: workspace workspace_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace
    ADD CONSTRAINT workspace_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: workspace_invite workspace_invite_invitee_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_invite
    ADD CONSTRAINT workspace_invite_invitee_user_id_fkey FOREIGN KEY (invitee_user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: workspace_invite workspace_invite_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_invite
    ADD CONSTRAINT workspace_invite_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspace(workspace_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: workspace_member workspace_member_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_member
    ADD CONSTRAINT workspace_member_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."user"(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: workspace_member workspace_member_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_member
    ADD CONSTRAINT workspace_member_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspace(workspace_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict 7Cm68pui6yjTXDQUOTXIbAXOSN2Swg2UjbfXCmqX7decxpFVS4yr8rtZWVM50pR

