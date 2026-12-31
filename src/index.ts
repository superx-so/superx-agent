import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import type { Argv } from "yargs";
import { ApiError, note } from "./api";
import { login, logout, status } from "./commands/auth";
import { me, accounts } from "./commands/accounts";
import { postsList, postsAnalytics, postsDraft, postsRemix, postsViralScore, postsTriage, repliesList, repliesReceived } from "./commands/posts";
import {
  toolsInlineEdit,
  toolsRephrase,
  toolsFactcheck,
} from "./commands/tools";
import { inspirationSearch, inspirationMedia } from "./commands/inspiration";
import { xPost, xReplies, xUser, xUserPosts } from "./commands/x";
import {
  contactsList,
  contactsReplies,
  contactsGet,
  contactsNotes,
  contactsNotesAdd,
  contactsNotesUpdate,
  contactsNotesDelete,
} from "./commands/contacts";
import {
  listsList,
  listsMembers,
  listsAddMember,
  listsRemoveMember,
  listsCreate,
  listsRename,
  listsDelete,
  listsAddMembers,
  listsRemoveMembers,
} from "./commands/lists";
import {
  datasetsList,
  datasetsGet,
  datasetsRows,
  datasetsExport,
  datasetsAddToList,
  datasetsCollect,
  datasetsResearch,
  datasetsOutreachDrafts,
  datasetsRefine,
} from "./commands/datasets";
import { audienceList } from "./commands/audience";
import {
  signalsAgents,
  signalsLeads,
  signalsSearch,
  signalsCreateAgent,
  signalsPauseAgent,
  signalsResumeAgent,
  signalsDeleteAgent,
  signalsUpdateAgent,
  signalsAddSignal,
  signalsRemoveSignal,
  signalsFeedback,
  signalsSuggestKeywords,
  signalsExpandIcp,
} from "./commands/signals";
import {
  workersList,
  workersSuggestions,
  workersDraft,
  workersSchedule,
  workersDismiss,
} from "./commands/workers";
import {
  engageFeeds,
  engagePosts,
  engageFeedsCreate,
  engageFeedsUpdate,
  engageFeedsDelete,
  engageMentions,
  engageReplyDraft,
} from "./commands/engage";
import {
  scheduledList,
  scheduledCreate,
  scheduledUpdate,
  scheduledDelete,
  plugTemplatesList,
  postsPublish,
  scheduledBulkRetime,
  scheduledBulkAutoRetweet,
  scheduledBulkDelete,
} from "./commands/scheduled";
import { mediaUpload } from "./commands/media";
import { tagsList, tagsCreate, tagsUpdate, tagsDelete } from "./commands/tags";
import {
  articlesList,
  articlesGet,
  articlesCreate,
  articlesUpdate,
  articlesDelete,
  articlesPublish,
  articlesSchedule,
  articlesUnschedule,
  articlesCover,
  articlesCoverStyles,
} from "./commands/articles";
import {
  contextGet,
  contextSet,
  contextProducts,
  contextProductsSet,
  contextProductsDelete,
  contextProductsReplace,
  contextRegenerateStyleGuide,
  contextScrapeProduct,
} from "./commands/context";
import {
  dmCampaign,
  dmCampaignStatus,
  dmCancel,
  dmQueue,
  dmLimits,
} from "./commands/dm";
import { queueGet, queueSet } from "./commands/queue";
import { skillsList, skillsInstall } from "./commands/skills";
import { plans } from "./commands/plans";
import { docs } from "./commands/docs";

/** Wrap a handler: API errors go to stderr with the API's error code, exit 1. */
function run<T>(handler: (argv: T) => Promise<void>): (argv: T) => Promise<void> {
  return async (argv: T) => {
    try {
      await handler(argv);
    } catch (err: any) {
      if (err instanceof ApiError) {
        const status = err.status ? ` (HTTP ${err.status})` : "";
        note(`Error [${err.code}]${status}: ${err.message}`);
        if (err.retryAfter !== null) {
          note(`Retry after ${err.retryAfter} seconds.`);
        }
      } else {
        note(`Error: ${err?.message || err}`);
      }
      process.exit(1);
    }
  };
}

const paginationOptions = (y: Argv) =>
  y
    .option("limit", { describe: "Items per page (max 100)", type: "number" })
    .option("page", { describe: "Page number (1-based)", type: "number" });

const accountOption = (y: Argv) =>
  y.option("account", {
    describe: "Account id (from `superx accounts`); defaults to your main account",
    type: "string",
  });

/**
 * Advanced-settings flags shared by scheduled:create and scheduled:update.
 * On create, omitted flags inherit your Default Post Settings from the
 * SuperX app; on update, omitted flags keep the post's current settings.
 * The --no-* forms turn a setting off (create) or remove it (update).
 */
// NOTE: the numeric flags below deliberately have NO `type: "number"` —
// yargs coerces boolean negation (--no-auto-retweet) to 0 under
// type:"number", which the API rejects (min 1). Untyped, positive use still
// parses as a number and --no-* yields false; applyAdvancedFlags validates
// and coerces the values.
const advancedSettingsOptions = (y: Argv) =>
  y
    .option("auto-retweet", {
      describe: "Auto retweet the post after this many hours (1-12); --no-auto-retweet turns it off",
    })
    .option("auto-retweet-remove", {
      describe: "Remove the auto retweet after this many hours (1-12); needs --auto-retweet",
    })
    .option("auto-delete", {
      describe: "Auto delete the post after this many hours (1-12) if it underperforms; --no-auto-delete turns it off",
    })
    .option("auto-delete-threshold", {
      describe: "Views threshold for --auto-delete: delete only below this many views (default 1000)",
    })
    .option("auto-plug", {
      describe: "Plug template id (from plug-templates:list) to auto-reply with; --no-auto-plug turns it off",
      type: "string",
    })
    .option("auto-plug-threshold", {
      describe: "Likes threshold for --auto-plug: the reply posts once the post hits this many likes",
    })
    .option("auto-dm-message", {
      describe: "Auto DM text (1-1000) sent to people who engage with the post; --no-auto-dm turns it off",
      type: "string",
    })
    .option("auto-dm-triggers", {
      describe: "Who gets the auto DM: comma list of reply,repost (retweet = repost). Default reply",
      type: "string",
    })
    .option("auto-dm-max", {
      describe: "Most people to auto DM for this post (1-100, default 100)",
    })
    .option("auto-dm-batch", {
      describe: "Send the auto DMs in one batch instead of as engagement arrives",
      type: "boolean",
    })
    .option("auto-dm", {
      describe: "Only the negated form is used: --no-auto-dm turns Auto DM off for this post",
      type: "boolean",
    })
    .option("super-followers", {
      describe: "Post to Super Followers only (--no-super-followers turns it off)",
      type: "boolean",
    });

yargs(hideBin(process.argv))
  .scriptName("superx")
  .usage("$0 <command> [options]")
  .command(
    "login",
    "Authenticate with a SuperX API key (guided paste or --key)",
    (y: Argv) =>
      y
        .option("key", {
          describe: "API key (sxk_...); omit to be prompted",
          type: "string",
        })
        .example('$0 login --key "sxk_..."', "Non-interactive login")
        .example("$0 login", "Guided login: prints the key page URL and prompts for a paste"),
    run(login)
  )
  .command("logout", "Remove stored credentials (~/.superx/credentials.json)", {}, run(logout))
  .command("status", "Check authentication, plan, and current rate-limit state", {}, run(status))
  .command("me", "Show the key owner, plan, and API key details", {}, run(me))
  .command(
    "accounts",
    "List the X accounts this key can read (main account first)",
    (y: Argv) => paginationOptions(y),
    run(accounts)
  )
  .command(
    "posts:list",
    "List published posts with engagement metrics",
    (y: Argv) =>
      paginationOptions(accountOption(y))
        .option("type", {
          describe: "Filter by post kind",
          type: "string",
          choices: ["posts", "replies", "all"],
        })
        .option("sort", {
          describe: "Sort order",
          type: "string",
          choices: ["posted_at", "likes", "impressions"],
        })
        .option("since", { describe: "Start of range (UTC ISO-8601, e.g. 2026-06-01T00:00:00Z)", type: "string" })
        .option("until", { describe: "End of range (UTC ISO-8601)", type: "string" })
        .example('$0 posts:list --sort likes --limit 10', "Top 10 posts by likes")
        .example('$0 posts:list --since "2026-06-01T00:00:00Z" --type posts', "Original posts since June"),
    run(postsList)
  )
  .command(
    "posts:analytics",
    "Account analytics: totals, daily series, follower change (default: last 30 days)",
    (y: Argv) =>
      accountOption(y)
        .option("since", { describe: "Start of range (UTC ISO-8601)", type: "string" })
        .option("until", { describe: "End of range (UTC ISO-8601)", type: "string" })
        .example('$0 posts:analytics --since "2026-06-01T00:00:00Z" --until "2026-07-01T00:00:00Z"', "June analytics"),
    run(postsAnalytics)
  )
  .command(
    "posts:draft",
    "Write post drafts in your voice from a brief (nothing is scheduled; costs AI credits)",
    (y: Argv) =>
      accountOption(y)
        .option("brief", {
          describe: "What the post should say: the data, angle, or notes to write from (required, max 2000 chars)",
          type: "string",
        })
        .option("count", {
          describe: "How many drafts to write, 1 to 3 (default 1). Each one costs credits",
          type: "number",
        })
        .option("voice", {
          describe: "Whose voice to write in; mine is the voice of the account passed in --account, or your main account if --account is omitted",
          type: "string",
          choices: ["mine", "creator", "hybrid"],
        })
        .option("creator", {
          describe: "X handle to borrow style from (needed for --voice creator or hybrid)",
          type: "string",
        })
        .option("mirror", {
          describe: "Text of a proven post whose SHAPE to copy (50-1500 chars); pick one with room for your data, a two-line aphorism squeezes the facts out; omit to have one picked",
          type: "string",
        })
        .option("collection", {
          describe: "Format collection id to bias the picked shape toward; used only without --mirror",
          type: "string",
        })
        .option("instructions", {
          describe: "Extra style instructions for this batch (max 500 chars)",
          type: "string",
        })
        .example('$0 posts:draft --brief "We cut churn from 6.2% to 3.8% by replacing the onboarding video with a checklist"', "One draft in your voice")
        .example('$0 posts:draft --brief "..." --count 3 --mirror "$(cat proven-post.txt)"', "Three drafts copying a proven post shape")
        .example('$0 posts:draft --brief "..." --voice hybrid --creator @naval', "Your substance, a creator's flavor"),
    run(postsDraft)
  )
  .command(
    "posts:remix",
    "Rewrite a post in your voice, near or far from the original (nothing is posted; costs AI credits)",
    (y: Argv) =>
      accountOption(y)
        .option("text", {
          describe: "The post to remix (required, max 4000 chars)",
          type: "string",
          demandOption: true,
        })
        .option("closeness", {
          describe: "0 keeps only the idea, 100 stays very close to the original wording (required)",
          type: "number",
          demandOption: true,
        })
        .option("instructions", {
          describe: "Extra direction for this remix (max 500 chars)",
          type: "string",
        })
        .option("author-handle", {
          describe: "The @handle that originally posted the text. Pass this account's own handle when remixing one of its own posts so the subject stays",
          type: "string",
        })
        .example('$0 posts:remix --text "$(cat post.txt)" --closeness 70', "A close rewrite in your voice")
        .example('$0 posts:remix --text "..." --closeness 20 --instructions "make it a question"', "A loose reinterpretation")
        .example('$0 posts:remix --text "$(cat old-post.txt)" --closeness 60 --author-handle @you', "Say one of your own posts again, same subject")
        .epilogue(
          "Returns TEXT ONLY. Nothing is posted or scheduled: save the result with posts:draft or scheduled:create once you are happy with it."
        ),
    run(postsRemix)
  )
  .command(
    "tools:inline-edit",
    "Edit one selected piece of a post, keeping the surrounding style (costs AI credits)",
    (y: Argv) =>
      accountOption(y)
        .option("text", {
          describe: "The selected piece to edit (required, max 4000 chars)",
          type: "string",
          demandOption: true,
        })
        .option("full", {
          describe: "The whole post the selection sits in, so the edit matches its style",
          type: "string",
        })
        .option("instruction", { describe: "Free-text direction, e.g. 'make this one line'", type: "string" })
        .option("type", {
          describe: "A preset edit instead of, or alongside, --instruction",
          type: "string",
          choices: [
            "grammar",
            "translate",
            "hook",
            "details",
            "concise",
            "engaging",
            "humorous",
            "creative",
            "sarcastic",
            "inspirational",
          ],
        })
        .example('$0 tools:inline-edit --text "the hook line" --full "$(cat post.txt)" --type hook', "Sharpen the hook in place")
        .epilogue("Provide --instruction, --type, or both. Returns TEXT ONLY; nothing is posted."),
    run(toolsInlineEdit)
  )
  .command(
    "tools:rephrase",
    "Rewrite a post one preset way (costs AI credits)",
    (y: Argv) =>
      accountOption(y)
        .option("type", {
          describe: "Which rewrite to apply. The style presets use your voice; the mechanical ones do not",
          type: "string",
          demandOption: true,
          choices: [
            "improve",
            "grammar",
            "translate",
            "hook",
            "details",
            "clarity",
            "engaging",
            "humorous",
            "positive",
            "creative",
            "sarcastic",
            "inspirational",
            "concise",
          ],
        })
        .option("text", { describe: "The post to rewrite (required)", type: "string", demandOption: true })
        .example('$0 tools:rephrase --type concise --text "$(cat post.txt)"', "Tighten a post")
        .epilogue("Returns TEXT ONLY; nothing is posted."),
    run(toolsRephrase)
  )
  .command(
    "tools:factcheck",
    "Check a statement against a web search and report true, false or unknown (costs AI credits)",
    (y: Argv) =>
      accountOption(y)
        .option("text", { describe: "The statement to check (required)", type: "string", demandOption: true })
        .example('$0 tools:factcheck --text "X has 600M daily active users"', "Check a claim before posting it")
        .epilogue(
          "The verdict is a model's reading of a couple of search results, not a guarantee. Read the sources it returns before acting on it."
        ),
    run(toolsFactcheck)
  )
  .command(
    "posts:viral-score",
    "Score one draft against this account's own normal post, with what helped and what hurt",
    (y: Argv) =>
      accountOption(y)
        .option("text", { describe: "The draft to score (required, max 4000 chars)", type: "string", demandOption: true })
        .option("image", { describe: "An image would be attached", type: "boolean" })
        .option("video", { describe: "A video would be attached", type: "boolean" })
        .option("quote", { describe: "The post quotes another post", type: "boolean" })
        .option("post-at", { describe: "When it would go out (UTC ISO-8601)", type: "string" })
        .option("population", {
          describe: "Score against the average training post instead of this account's own posts",
          type: "boolean",
        })
        .example('$0 posts:viral-score --text "$(cat draft.txt)"', "Score a draft before you send it")
        .example('$0 posts:viral-score --text "..." --image', "Score it as a post with an image")
        .epilogue(
          "The score compares this draft with the account's OWN recent posts. It is not a reach prediction and it knows nothing about follower count. Rewrite and score again until the score stops rising, and read any warnings as a stop sign: asking for replies or sending readers off the platform can never raise it."
        ),
    run(postsViralScore)
  )
  .command(
    "posts:triage <query>",
    "Sort recent public posts on a topic into Read, Pass or Not sure (costs AI credits)",
    (y: Argv) =>
      accountOption(y)
        .positional("query", {
          describe: "Topic, phrase or search expression (2-80 characters)",
          type: "string",
        })
        .option("days", {
          describe: "How far back to search, 1 to 7 days (default 3)",
          type: "number",
        })
        .example('$0 posts:triage "coding agents"', "What is worth reading on a topic today")
        .example('$0 posts:triage "indie SaaS" --days 7', "The past week instead of the past three days")
        .epilogue(
          "Judges the TEXT of each post and never sees who wrote it, so read the result as a call on the writing rather than a rating of a person. Up to 40 posts a run, 2 credits, and each plan has a daily cap. Nothing is posted, saved or sent."
        ),
    run(postsTriage)
  )
  .command(
    "replies:list",
    "List replies the account has sent (newest first)",
    (y: Argv) =>
      paginationOptions(accountOption(y))
        .option("since", { describe: "Start of range (UTC ISO-8601)", type: "string" })
        .option("until", { describe: "End of range (UTC ISO-8601)", type: "string" }),
    run(repliesList)
  )
  .command(
    "replies:received",
    "List replies your audience has sent you across all your posts",
    (y: Argv) =>
      paginationOptions(accountOption(y))
        .option("sort", {
          describe: "Sort order",
          type: "string",
          choices: ["recent", "most_liked"],
        })
        .option("since", { describe: "Start of range (UTC ISO-8601)", type: "string" })
        .option("until", { describe: "End of range (UTC ISO-8601)", type: "string" })
        .example("$0 replies:received --limit 10", "Ten newest audience replies")
        .example('$0 replies:received --sort most_liked --since "2026-06-01T00:00:00Z"', "Best-liked replies since June"),
    run(repliesReceived)
  )
  .command(
    "inspiration:search <query>",
    "Search a library of 50M+ high-performing posts for inspiration",
    (y: Argv) =>
      paginationOptions(y)
        .positional("query", { describe: "Topic or theme to search for", type: "string" })
        .option("sort", {
          describe: "Sort order",
          type: "string",
          choices: ["relevant", "recent", "likes", "reposts", "impressions", "outlier"],
        })
        .option("min-likes", { describe: "Only posts with at least this many likes", type: "number" })
        .option("min-reposts", { describe: "Only posts with at least this many reposts", type: "number" })
        .option("min-replies", { describe: "Only posts with at least this many replies", type: "number" })
        .option("min-bookmarks", { describe: "Only posts with at least this many bookmarks", type: "number" })
        .option("min-impressions", { describe: "Only posts with at least this many impressions", type: "number" })
        .option("min-followers", { describe: "Only posts from authors with at least this many followers", type: "number" })
        .option("max-followers", { describe: "Only posts from authors with at most this many followers", type: "number" })
        .option("min-outlier-score", {
          describe: "Only posts with at least this outlier score (1.0 = expected engagement for the author's size, max 1000)",
          type: "number",
        })
        .option("min-length", { describe: "Only posts with at least this many characters", type: "number" })
        .option("since", { describe: "Only posts after this time (UTC ISO-8601)", type: "string" })
        .option("until", { describe: "Only posts before this time (UTC ISO-8601)", type: "string" })
        .option("lang", { describe: "Language code (default en)", type: "string" })
        .option("exclude-topics", { describe: "Comma-separated topics to exclude", type: "string" })
        .example('$0 inspiration:search "build in public" --limit 10', "Ten posts about building in public")
        .example('$0 inspiration:search "indie hackers" --sort outlier --min-likes 500', "Overperformers with 500+ likes"),
    run(inspirationSearch)
  )
  .command(
    "inspiration:media [query]",
    "Search the cross-platform media index behind the app's Inspiration > Media tab",
    (y: Argv) =>
      y
        .positional("query", {
          describe: "What to search for. Omit to browse the newest media",
          type: "string",
        })
        .option("platforms", {
          describe: "Comma-separated platforms: x, instagram, youtube, threads, reddit, linkedin",
          type: "string",
        })
        .option("time-filter", {
          describe: "How recent the media must be",
          type: "string",
          choices: ["all", "24h", "7d", "30d"],
        })
        .option("media-type", {
          describe: "Media kind",
          type: "string",
          choices: ["all", "video", "image"],
        })
        .option("content-type", {
          describe: "Free-text content-type label as stored in the index; an unknown label returns nothing and still costs a search",
          type: "string",
        })
        .option("limit", {
          describe: "Items to return (1-120, default 20). No pagination: 120 is one query's maximum",
          type: "number",
        })
        .example('$0 inspiration:media "founder morning routine" --limit 10', "Ten media posts on that theme")
        .example("$0 inspiration:media --platforms youtube,instagram", "Browse the newest video-platform media"),
    run(inspirationMedia)
  )
  .command(
    "contacts:list",
    "List the people who engage with you most",
    (y: Argv) =>
      paginationOptions(accountOption(y)).option("sort", {
        describe: "Sort order",
        type: "string",
        choices: ["engagement", "replies", "reposts"],
      }),
    run(contactsList)
  )
  .command(
    "contacts:replies <id>",
    "List a contact's replies to you (their id from contacts:list)",
    (y: Argv) =>
      paginationOptions(accountOption(y))
        .positional("id", { describe: "Contact id", type: "string" })
        .option("sort", {
          describe: "Sort order",
          type: "string",
          choices: ["recent", "most_liked"],
        }),
    run(contactsReplies)
  )
  .command(
    "contacts:get <id>",
    "Show one person: profile, follower counts and the lists they are in (your known contacts only: engagers, contact-list members, signal leads)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Numeric X user id (from contacts:list, lists:members or signals:leads)", type: "string" })
        .option("refresh", {
          describe: "Refresh the profile from X when the stored copy is stale (counts against the enrichment limit)",
          type: "boolean",
        }),
    run(contactsGet)
  )
  .command(
    "contacts:notes <id>",
    "List your private notes about one person (newest first)",
    (y: Argv) =>
      accountOption(y).positional("id", { describe: "Numeric X user id", type: "string" }),
    run(contactsNotes)
  )
  .command(
    "contacts:notes:add <id>",
    "Write a private note about one person (never posted anywhere; known contacts only: engagers, contact-list members, signal leads)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Numeric X user id", type: "string" })
        .option("body", { describe: "Note text (1-5000 chars)", type: "string", demandOption: true })
        .example('$0 contacts:notes:add 44196397 --body "Met at the SaaS meetup, wants a demo"', "Add a note"),
    run(contactsNotesAdd)
  )
  .command(
    "contacts:notes:update <id> <noteId>",
    "Rewrite one note (the new body fully replaces the old one)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Numeric X user id", type: "string" })
        .positional("noteId", { describe: "Note id (from contacts:notes)", type: "string" })
        .option("body", { describe: "Replacement note text (1-5000 chars)", type: "string", demandOption: true }),
    run(contactsNotesUpdate)
  )
  .command(
    "contacts:notes:delete <id> <noteId>",
    "Delete one note (note id from contacts:notes)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Numeric X user id", type: "string" })
        .positional("noteId", { describe: "Note id (from contacts:notes)", type: "string" }),
    run(contactsNotesDelete)
  )
  .command(
    "lists:list",
    "List your contact lists (system lists are read-only)",
    (y: Argv) => accountOption(y),
    run(listsList)
  )
  .command(
    "lists:members <id>",
    "List the members of a contact list you created",
    (y: Argv) =>
      paginationOptions(accountOption(y))
        .positional("id", { describe: "List id (from lists:list)", type: "string" })
        .option("q", { describe: "Filter members by handle or name substring", type: "string" }),
    run(listsMembers)
  )
  .command(
    "lists:add-member <id>",
    "Add a person to a contact list by handle or X user id",
    (y: Argv) =>
      y
        .positional("id", { describe: "List id (from lists:list)", type: "string" })
        .option("handle", { describe: "X username, with or without the @", type: "string" })
        .option("x-user-id", { describe: "Numeric X user id", type: "string" })
        .example('$0 lists:add-member abc123 --handle levelsio', "Add by handle")
        .example("$0 lists:add-member abc123 --x-user-id 44196397", "Add by X user id"),
    run(listsAddMember)
  )
  .command(
    "lists:remove-member <id> <memberId>",
    "Remove a member from a contact list (member id from lists:members)",
    (y: Argv) =>
      y
        .positional("id", { describe: "List id (from lists:list)", type: "string" })
        .positional("memberId", { describe: "Member id (from lists:members)", type: "string" }),
    run(listsRemoveMember)
  )
  .command(
    "lists:create",
    "Create a contact list (names are not unique)",
    (y: Argv) =>
      accountOption(y)
        .option("name", { describe: "List name (1-120 chars)", type: "string", demandOption: true })
        .example('$0 lists:create --name "Founder prospects"', "Create a list"),
    run(listsCreate)
  )
  .command(
    "lists:rename <id>",
    "Rename a contact list you created (system lists are read-only)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "List id (from lists:list)", type: "string" })
        .option("name", { describe: "New name (1-120 chars)", type: "string", demandOption: true }),
    run(listsRename)
  )
  .command(
    "lists:delete <id>",
    "Delete a contact list you created and its membership (the people stay)",
    (y: Argv) =>
      accountOption(y).positional("id", { describe: "List id (from lists:list)", type: "string" }),
    run(listsDelete)
  )
  .command(
    "lists:add-members <id>",
    "Add up to 500 people at once by X user id (ids SuperX already knows)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "List id (from lists:list)", type: "string" })
        .option("x-user-ids", {
          describe: "Comma list of numeric X user ids (max 500); ids SuperX has never seen come back in not_found",
          type: "string",
          demandOption: true,
        })
        .example("$0 lists:add-members abc123 --x-user-ids 44196397,1234567890", "Add two people by id"),
    run(listsAddMembers)
  )
  .command(
    "lists:remove-members <id>",
    "Remove up to 500 members at once by member id (from lists:members)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "List id (from lists:list)", type: "string" })
        .option("member-ids", {
          describe: "Comma list of member ids (max 500, from lists:members)",
          type: "string",
          demandOption: true,
        }),
    run(listsRemoveMembers)
  )
  .command(
    "datasets:list",
    "List the audience collections Ask SuperX built in the app (kept for 30 days)",
    (y: Argv) => paginationOptions(y),
    run(datasetsList)
  )
  .command(
    "datasets:get <id>",
    "Read one dataset: status, counts, coverage (poll this while it collects)",
    (y: Argv) =>
      y.positional("id", { describe: "Dataset id (from datasets:list)", type: "string" }),
    run(datasetsGet)
  )
  .command(
    "datasets:rows <id>",
    "Read a page of a ready dataset's rows, exactly as collected",
    (y: Argv) =>
      paginationOptions(y).positional("id", {
        describe: "Dataset id (from datasets:list)",
        type: "string",
      }),
    run(datasetsRows)
  )
  .command(
    "datasets:export <id>",
    "Download a ready dataset as CSV (XLSX stays in the SuperX app)",
    (y: Argv) =>
      y
        .positional("id", { describe: "Dataset id (from datasets:list)", type: "string" })
        .option("out", {
          describe: "File to write; defaults to the server's filename in the current directory. Use - to stream the CSV to stdout",
          type: "string",
          // Without requiresArg, yargs drops a lone `-` and strict mode
          // rejects it as an unknown argument, so `--out -` would fail.
          requiresArg: true,
        })
        .example("$0 datasets:export abc123", "Write superx-dataset-<title>-<date>.csv here")
        .example("$0 datasets:export abc123 --out - | head", "Stream the CSV to stdout"),
    run(datasetsExport)
  )
  .command(
    "datasets:add-to-list <id>",
    "Copy the people in a ready dataset into a contact list you created",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Dataset id (from datasets:list)", type: "string" })
        .option("list-id", {
          describe: "Contact list id (from lists:list) that receives the people",
          type: "string",
          demandOption: true,
        })
        .example("$0 datasets:add-to-list abc123 --list-id def456", "Add the dataset's people to a list"),
    run(datasetsAddToList)
  )
  .command(
    "datasets:collect",
    "Collect an audience (or your own posts) into a new dataset",
    (y: Argv) =>
      accountOption(y)
        .option("source", {
          describe: "Who to collect",
          type: "string",
          choices: [
            "repliers",
            "quoters",
            "reposters",
            "list_members",
            "my_replies",
            "my_posts",
          ],
          demandOption: true,
        })
        .option("target", {
          describe: "Post URL or id (repliers, quoters, reposters), or X list URL or id (list_members). Not used for my_posts / my_replies",
          type: "string",
        })
        .option("title", { describe: "Title for the dataset", type: "string" })
        .option("max-rows", { describe: "Rows to collect at most (1-1000, default 500)", type: "number" })
        .option("keywords", {
          describe: "Comma list: keep only rows whose reply, quote or post text contains one of these",
          type: "string",
        })
        .option("bio-keywords", {
          describe: "Comma list: keep only people whose X bio contains one of these",
          type: "string",
        })
        .option("min-followers", { describe: "Keep only people with at least this many followers", type: "number" })
        .option("require-website", { describe: "Keep only people with a website in their profile", type: "boolean" })
        .option("require-can-dm", { describe: "Keep only people whose DMs look open", type: "boolean" })
        .option("since-days", { describe: "Own posts only: keep posts from the last N days", type: "number" })
        .option("sort", {
          describe: "Own posts only: which posts to keep when max-rows cuts the list",
          type: "string",
          choices: ["recent", "likes", "impressions"],
        })
        .option("wait", {
          describe: "Poll until a background collection is ready (up to 15 minutes)",
          type: "boolean",
        })
        .example(
          "$0 datasets:collect --source repliers --target https://x.com/me/status/123 --wait",
          "Collect everyone who replied and wait for it"
        )
        .epilogue(
          "Costs one of 10 collections a day, shared with the collections Ask SuperX runs in the app. A big collection answers with status collecting and keeps running in the background: poll it with datasets:get, or pass --wait."
        ),
    run(datasetsCollect)
  )
  .command(
    "datasets:research",
    "Research people into outreach briefs saved as a dataset",
    (y: Argv) =>
      accountOption(y)
        .option("handles", {
          describe: "Comma list of X handles to research (with or without the @). Max 25",
          type: "string",
        })
        .option("list", { describe: "Research the members of this contact list id", type: "string" })
        .option("agent", { describe: "Research this signal agent's leads (numeric id)", type: "number" })
        .option("dataset", { describe: "Research the people in this dataset id", type: "string" })
        .option("max", { describe: "Profiles to research, first N from the source (1-25, default 10)", type: "number" })
        .option("focus", {
          describe: "Optional steer, e.g. 'founders who might need audience-growth tooling'",
          type: "string",
        })
        .option("title", { describe: "Title for the briefs dataset", type: "string" })
        .option("wait", {
          describe: "Poll until a background research run is ready (up to 15 minutes)",
          type: "boolean",
        })
        .example(
          "$0 datasets:research --handles levelsio,naval --focus 'audience-growth tooling'",
          "Research two handles into briefs"
        )
        .epilogue(
          "Give exactly one source: --handles, --list, --agent or --dataset. Costs 1 AI credit per profile actually researched (the rest are returned) plus one of the plan's daily research runs. More than 5 profiles run in the background: the result says status collecting, so poll with datasets:get or pass --wait. Live-data actions also draw on a platform-wide fair-use ceiling shared by every account."
        ),
    run(datasetsResearch)
  )
  .command(
    "datasets:outreach-drafts <id>",
    "Draft one personalized message per person in a research dataset (text only, nothing is sent)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Research dataset id (from datasets:research)", type: "string" })
        .option("format", {
          describe: "The template or example message every draft should follow (10-1000 chars)",
          type: "string",
          demandOption: true,
        })
        .option("instructions", {
          describe: "Optional extra steer: tone, what to emphasize, what to avoid",
          type: "string",
        })
        .example(
          "$0 datasets:outreach-drafts abc123 --format \"hey [first]! <personalization>. would love to trade notes\"",
          "Draft messages onto the dataset"
        )
        .epilogue(
          "The drafts are TEXT: they are stored on the dataset (read them with datasets:rows) and a person sends them from the SuperX app. Nothing here sends a DM. Re-running overwrites every draft. [name], [first] and [handle] tokens are kept for per-recipient fill-in at send time."
        ),
    run(datasetsOutreachDrafts)
  )
  .command(
    "datasets:refine <id>",
    "Filter a dataset by what each person wrote, into a new dataset",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Source dataset id (from datasets:list)", type: "string" })
        .option("criterion", {
          describe: "What the rows to match look like, judged on each row's own text",
          type: "string",
          demandOption: true,
        })
        .option("keep", {
          describe: "Keep the rows that MATCH (default). --no-keep keeps the rows that do not",
          type: "boolean",
        })
        .option("sort", {
          describe: "Sort the kept rows descending before the limit",
          type: "string",
          choices: ["followers", "likes", "none"],
        })
        .option("limit", { describe: "Keep at most this many rows after filtering and sorting", type: "number" })
        .option("title", { describe: "Title for the new dataset", type: "string" })
        .option("wait", {
          describe: "Poll until a background refinement is ready (up to 15 minutes)",
          type: "boolean",
        })
        .example(
          "$0 datasets:refine abc123 --criterion 'supportive or neutral, not hostile' --sort followers",
          "Keep the friendly repliers, best-followed first"
        )
        .epilogue(
          "The source dataset is untouched. Only datasets whose rows carry text (repliers, quoters) can be refined this way. Rows the classifier cannot judge are KEPT and counted as unclear. A refinement creates a dataset, so it counts against the same 10 collections a day, and it costs AI credits."
        ),
    run(datasetsRefine)
  )
  // `<id|url>` is a yargs ALIAS pair, not a literal name: it sets both
  // argv.id and argv.url to the same value, and prints as "id, url" in
  // --help. It is used so the help text matches docs.superx.so/cli exactly.
  .command(
    "x:post <id|url>",
    "Look up one public X post live (URL or numeric id)",
    (y: Argv) =>
      y
        .positional("id", { describe: "Post URL or bare numeric post id", type: "string" })
        .option("quotes", {
          describe: "Also fetch a page of the posts quoting it (costs a second unit)",
          type: "boolean",
        })
        .example("$0 x:post https://x.com/levelsio/status/1938765432109876543", "Read that post"),
    run(xPost)
  )
  .command(
    "x:replies <id|url>",
    "Top replies by likes to a public X post, live (a sample, not every reply)",
    (y: Argv) =>
      y
        .positional("id", { describe: "Post URL or bare numeric post id", type: "string" })
        .option("limit", { describe: "Replies to return (1-20, default 10)", type: "number" })
        .option("worth-replying", {
          describe:
            "Instead return up to 3 judged small-account replies with at most one reply so far, each with a person block (costs 5 units; excludes your own accounts)",
          type: "boolean",
        })
        .example("$0 x:replies 1938765432109876543 --limit 20", "The twenty best-liked replies")
        .example(
          "$0 x:replies 1938765432109876543 --worth-replying",
          "Up to 3 small-account replies worth answering"
        ),
    run(xReplies)
  )
  .command(
    "x:user <handle>",
    "Look up one public X profile live (@ optional)",
    (y: Argv) =>
      y
        .positional("handle", { describe: "The account's @handle", type: "string" })
        .example("$0 x:user @levelsio", "Read that profile"),
    run(xUser)
  )
  .command(
    "x:user-posts <handle>",
    "One live page of an account's latest posts, newest first",
    (y: Argv) =>
      y
        .positional("handle", { describe: "The account's @handle", type: "string" })
        .option("limit", { describe: "Posts to return (1-20, default 10)", type: "number" })
        .option("reposts", {
          describe: "Include reposts (default). Use --no-reposts for own posts only",
          type: "boolean",
          default: true,
        })
        .example("$0 x:user-posts levelsio --no-reposts", "Their own recent posts, no reposts"),
    run(xUserPosts)
  )
  .command(
    "signals:agents",
    "List your signal agents (automated lead finders) with their watched signals",
    (y: Argv) => accountOption(y),
    run(signalsAgents)
  )
  .command(
    "signals:search",
    "Search X now for people matching an audience description (saves nothing)",
    (y: Argv) =>
      accountOption(y)
        .option("keywords", {
          describe:
            "2-5 seed angles of how the BUYER talks, 2-3 words each, comma-separated: workflows, tools they already pay for, jargon, a symptom. Not the product's name, no search operators",
          type: "string",
          demandOption: true,
        })
        .option("icp", {
          describe: "Who counts as a good lead, in 1-2 sentences: role, domain, and the intent that qualifies them",
          type: "string",
          demandOption: true,
        })
        .option("offer", {
          describe:
            "What you are selling, one sentence (3-300 chars). The search plans its queries from this",
          type: "string",
        })
        .option("precision", {
          describe: "high = only confident matches; discovery (default) = broader adjacent matches",
          type: "string",
          choices: ["high", "discovery"],
        })
        .option("max", { describe: "Leads to return at most (1-30, default 10)", type: "number" })
        .option("max-age-days", {
          describe:
            "Only posts from the last N days count (1-90, default 30). Use 7 to catch a fresh pain point",
          type: "number",
        })
        .example(
          "$0 signals:search --offer 'ChurnRadar, retention analytics for B2B SaaS' --keywords 'cancelled today, mrr dropped, renewal call' --icp 'B2B SaaS founders worried about retention'",
          "Find people posting about churn right now"
        )
        .epilogue(
          "This CREATES NOTHING: no signal agent, no saved leads. Use signals:create-agent for an audience that keeps filling up. Reading X live costs AI credits (at least 1) plus one of the plan's daily lead searches, and draws on a platform-wide fair-use ceiling shared by every account. Takes up to a minute."
        ),
    run(signalsSearch)
  )
  .command(
    "signals:leads",
    "List the leads your signal agents have found (newest first)",
    (y: Argv) =>
      paginationOptions(accountOption(y))
        .option("agent", { describe: "Narrow to one agent by its numeric id (from signals:agents)", type: "number" })
        .option("deposited", {
          describe: "true = only leads already saved to the agent's contact list, false = only new ones",
          type: "boolean",
        })
        .option("since", { describe: "Only leads discovered after this time (UTC ISO-8601)", type: "string" })
        .option("until", { describe: "Only leads discovered before this time (UTC ISO-8601)", type: "string" })
        .example("$0 signals:leads --limit 10", "Ten newest leads across all agents")
        .example("$0 signals:leads --agent 3 --deposited false", "New leads from agent 3 not yet in its list"),
    run(signalsLeads)
  )
  .command(
    "signals:create-agent",
    "Create a signal agent (automated lead finder); leads land in Signals over the next minutes and days",
    (y: Argv) =>
      y
        .option("name", { describe: "Agent name (max 80 chars)", type: "string", demandOption: true })
        .option("icp", {
          describe: "Who the ideal leads are: role, product, pains, buying intent (max 500 chars)",
          type: "string",
          demandOption: true,
        })
        .option("precision", {
          describe: "high = fewer, stricter matches (default); discovery = broader net",
          type: "string",
          choices: ["high", "discovery"],
        })
        .option("list-id", {
          describe: "Contact list id (from lists:list) that receives the leads; omit to auto-create one",
          type: "string",
        })
        .option("keyword", {
          describe: "Plain-language search description to watch (repeat the flag, 1-5); omit to auto-suggest from --icp",
          type: "string",
          array: true,
        })
        .option("signal", {
          describe:
            'Non-keyword signal as "type:target" (repeat the flag). Types: keyword, profile, follower, list. Combined with --keyword, at most 5',
          type: "string",
          array: true,
        })
        .option("idempotency-key", {
          describe: "Idempotency-Key header (max 64 chars); retries with the same key return the original result",
          type: "string",
        })
        .example(
          '$0 signals:create-agent --name "Build in public" --icp "Indie founders building SaaS in public" --keyword "building in public" --keyword "just shipped my MVP"',
          "Create an agent with explicit keywords"
        )
        .example(
          '$0 signals:create-agent --name "Agency leads" --icp "Marketing agency owners struggling with reporting"',
          "Create an agent with auto-suggested keywords and an auto-created list"
        )
        .example(
          '$0 signals:create-agent --name "Naval orbit" --icp "..." --signal "profile:@naval" --signal "follower:@naval"',
          "Create an agent watching an account and its followers"
        ),
    run(signalsCreateAgent)
  )
  .command(
    "signals:update-agent <id>",
    "Edit a signal agent's name, ICP, precision mode, destination list or status",
    (y: Argv) =>
      y
        .positional("id", { describe: "Agent id (from signals:agents)", type: "number" })
        .option("name", { describe: "New agent name (max 80 chars)", type: "string" })
        .option("icp", { describe: "New ideal-customer description (max 500 chars)", type: "string" })
        .option("precision", {
          describe: "high = fewer, stricter matches; discovery = broader net",
          type: "string",
          choices: ["high", "discovery"],
        })
        .option("list-id", {
          describe: "Contact list id (from lists:list) that receives the leads",
          type: "string",
        })
        .option("status", {
          describe: "active = resume finding leads; paused = stop",
          type: "string",
          choices: ["active", "paused"],
        })
        .example('$0 signals:update-agent 3 --icp "Series A founders hiring their first RevOps lead"', "Retune the scoring")
        .example("$0 signals:update-agent 3 --list-id abc123", "Send new leads to a different list"),
    run(signalsUpdateAgent)
  )
  .command(
    "signals:add-signal <id>",
    "Add one thing for an agent to watch (a search, an account, its followers, or an X list)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Agent id (from signals:agents)", type: "number" })
        .option("type", {
          describe: "What to watch",
          type: "string",
          choices: ["keyword_watch", "profile_watch", "follower_watch", "list_watch"],
          demandOption: true,
        })
        .option("query", { describe: "For keyword_watch: the search description (max 180 chars)", type: "string" })
        .option("handle", { describe: "For profile_watch / follower_watch: an X username", type: "string" })
        .option("list", { describe: "For list_watch: a public X list id or x.com/i/lists link", type: "string" })
        .example('$0 signals:add-signal 3 --type keyword_watch --query "just raised a seed round"', "Watch a search")
        .example("$0 signals:add-signal 3 --type follower_watch --handle naval", "Watch who an account follows"),
    run(signalsAddSignal)
  )
  .command(
    "signals:remove-signal <id> <signalId>",
    "Remove one signal from an agent (leads it already found stay)",
    (y: Argv) =>
      y
        .positional("id", { describe: "Agent id (from signals:agents)", type: "number" })
        .positional("signalId", { describe: "Signal id (from the agent's signals in signals:agents)", type: "number" }),
    run(signalsRemoveSignal)
  )
  .command(
    "signals:feedback <leadId>",
    "Record your verdict on one lead: --fit, --not-fit or --clear",
    (y: Argv) =>
      accountOption(y)
        .positional("leadId", { describe: "Numeric lead id (from signals:leads)", type: "number" })
        .option("fit", { describe: "Mark the lead a good match", type: "boolean" })
        .option("not-fit", { describe: "Mark the lead a bad match", type: "boolean" })
        .option("clear", { describe: "Remove any verdict on the lead", type: "boolean" })
        .example("$0 signals:feedback 4821 --fit", "Teach the scorer this lead was right")
        .epilogue("The verdict trains the scorer, so record it on leads you actually reviewed."),
    run(signalsFeedback)
  )
  .command(
    "signals:suggest-keywords",
    "Turn an audience description into 2 or 3 keyword-watch ideas (free, creates nothing)",
    (y: Argv) =>
      accountOption(y)
        .option("icp", {
          describe: "Who the ideal customer is, in plain language (3 to 500 chars)",
          type: "string",
          demandOption: true,
        })
        .example(
          `$0 signals:suggest-keywords --icp "B2B SaaS founders worried about churn"`,
          "Ideas to watch for that audience"
        )
        .epilogue(
          "Saves nothing and costs no AI credits. Pass a suggestion you like to signals:create-agent --keyword, or signals:add-signal --type keyword_watch."
        ),
    run(signalsSuggestKeywords)
  )
  .command(
    "signals:expand-icp",
    "Build the scoring rubric a signal agent qualifies people with, from a description or a website (free)",
    (y: Argv) =>
      accountOption(y)
        .option("text", {
          describe: "Who the ideal customer is, in plain language (3 to 500 chars)",
          type: "string",
        })
        .option("url", {
          describe: "A product or company website to read instead; also returns a description and keyword ideas",
          type: "string",
        })
        .example(
          `$0 signals:expand-icp --text "Indie founders building SaaS in public"`,
          "Rubric from a description"
        )
        .example("$0 signals:expand-icp --url superx.so", "Rubric, description and keyword ideas from a site")
        .epilogue(
          "Provide --text or --url, not both. Saves nothing and costs no AI credits; --url reads a page on the account's allowance of 20 page reads a day, shared with the SuperX app, and takes up to a minute. The rubric is a reading of the description, not a field you can store: agents are created with --icp, so use it to sharpen that text first. With --url, the icp_description it returns is what you pass to signals:create-agent --icp."
        ),
    run(signalsExpandIcp)
  )
  .command(
    "signals:pause-agent <id>",
    "Pause a signal agent (it stops finding leads until resumed)",
    (y: Argv) => y.positional("id", { describe: "Agent id (from signals:agents)", type: "number" }),
    run(signalsPauseAgent)
  )
  .command(
    "signals:resume-agent <id>",
    "Resume a paused signal agent",
    (y: Argv) => y.positional("id", { describe: "Agent id (from signals:agents)", type: "number" }),
    run(signalsResumeAgent)
  )
  .command(
    "signals:delete-agent <id>",
    "Delete a signal agent (its saved leads and contact list stay untouched)",
    (y: Argv) => y.positional("id", { describe: "Agent id (from signals:agents)", type: "number" }),
    run(signalsDeleteAgent)
  )
  .command(
    "workers:list",
    "List your Workers (the agents that write posts for you on a schedule)",
    (y: Argv) =>
      accountOption(y)
        .example("$0 workers:list", "Your Workers, their schedules and next run times")
        .epilogue(
          "Workers are created, edited and run in the SuperX app. This reads them so you can tell which Worker a suggestion came from."
        ),
    run(workersList)
  )
  .command(
    "workers:suggestions",
    "List the posts your Workers have written, newest first",
    (y: Argv) =>
      paginationOptions(accountOption(y))
        .option("status", {
          describe:
            "to_review (default) = waiting on you; drafted / scheduled = already saved; dismissed = cleared; all = everything",
          type: "string",
          choices: ["to_review", "drafted", "scheduled", "dismissed", "all"],
        })
        .option("worker", { describe: "Narrow to one Worker by its numeric id (from workers:list)", type: "number" })
        .example("$0 workers:suggestions --limit 10", "Ten newest posts waiting for review")
        .example("$0 workers:suggestions --worker 3 --status all", "Everything Worker 3 has written")
        .epilogue(
          "Reading suggestions costs nothing and changes nothing. Act on one with workers:draft, workers:schedule or workers:dismiss."
        ),
    run(workersSuggestions)
  )
  .command(
    "workers:draft <id>",
    "Save one Worker suggestion as a draft (nothing is posted)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Suggestion id (from workers:suggestions)", type: "number" })
        .example("$0 workers:draft 4821", "Move it into Drafts, where scheduled:list --status draft finds it")
        .epilogue(
          "The draft keeps the Worker's text as written. Edit it with scheduled:update, or rewrite it first with posts:remix and then save your own version."
        ),
    run(workersDraft)
  )
  .command(
    "workers:schedule <id>",
    "Schedule one Worker suggestion to post at a given time",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Suggestion id (from workers:suggestions)", type: "number" })
        .option("at", {
          describe: "When to post, UTC ISO-8601 (for example 2026-09-15T14:00:00Z)",
          type: "string",
          demandOption: true,
        })
        .example("$0 workers:schedule 4821 --at 2026-09-15T14:00:00Z", "Queue it for Tuesday afternoon")
        .epilogue(
          "The post does not inherit your Default Post Settings: it carries only what this call passes, which is nothing beyond the time. Add auto retweet, auto plug or auto delete afterwards with scheduled:update, which also retimes it; scheduled:delete cancels it."
        ),
    run(workersSchedule)
  )
  .command(
    "workers:dismiss <id>",
    "Clear one Worker suggestion out of the To review list",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Suggestion id (from workers:suggestions)", type: "number" })
        .example("$0 workers:dismiss 4821", "Skip this one")
        .epilogue(
          "Dismissing drops it from the default to_review list. It stays readable with --status dismissed, and nothing already drafted or scheduled is affected."
        ),
    run(workersDismiss)
  )
  .command(
    "engage:feeds",
    "List the Engage feeds set up in the app",
    (y: Argv) =>
      accountOption(y)
        .example("$0 engage:feeds", "Feed ids, types, and what one fetch costs")
        .example("$0 engage:feeds --account <account-id>", "Feeds saved on a linked account"),
    run(engageFeeds)
  )
  .command(
    "engage:posts <feedId>",
    "Fetch the posts an Engage feed surfaces (for review; replies are sent by a person in the app)",
    (y: Argv) =>
      accountOption(y)
        .positional("feedId", { describe: "Feed id (from engage:feeds)", type: "string" })
        .option("limit", {
          describe:
            "Posts to return, 1-50 (default 20). Applies to keyword feeds; list feeds return one page (about 10 to 25 posts) and --limit only trims it",
          type: "number",
        })
        .option("mode", {
          describe: "top = highest-signal posts first (default); latest = newest first",
          type: "string",
          choices: ["top", "latest"],
        })
        .option("fresh", {
          describe: "true = skip the cache and fetch new posts; false = allow cached posts (default)",
          type: "boolean",
        })
        .option("include-replied", {
          describe:
            "true = keep posts already replied to, skipped, or blocked and flag them with `replied`; false = leave them out (default)",
          type: "boolean",
        })
        .option("exclude", {
          describe:
            "Comma list of post ids to leave out (max 100); this is how you page: pass the ids you already have to get the next batch",
          type: "string",
        })
        .example("$0 engage:posts <feed-id> --limit 50", "One big page from a keyword feed")
        .example("$0 engage:posts <feed-id> --mode latest --fresh true", "Newest posts, skipping the cache")
        .example("$0 engage:posts <feed-id> --exclude 1234567890,1234567891", "Next batch, minus the posts you have"),
    run(engagePosts)
  )
  .command(
    "engage:feeds:create",
    "Save a new Engage feed (keywords, a public X list, or one of your contact lists)",
    (y: Argv) =>
      accountOption(y)
        .option("name", { describe: "Feed name (1-40 chars)", type: "string", demandOption: true })
        .option("keyword", {
          describe: "Search term for a keyword feed (repeat the flag, 1-5)",
          type: "string",
          array: true,
        })
        .option("x-list", {
          describe: "Public X list id or x.com/i/lists link for an X list feed",
          type: "string",
        })
        .option("list-id", { describe: "Contact list id (from lists:list) for a list feed", type: "string" })
        .example('$0 engage:feeds:create --name "AI builders" --keyword "shipping with LLMs" --keyword "eval harness"', "A keyword feed")
        .example('$0 engage:feeds:create --name "Founders" --x-list https://x.com/i/lists/1234567890', "A public X list feed")
        .epilogue(
          "Use exactly one source. A new feed does not become the feed the SuperX app has open. Up to 8 feeds per account."
        ),
    run(engageFeedsCreate)
  )
  .command(
    "engage:feeds:update <feedId>",
    "Rename an Engage feed, replace what it watches, or both",
    (y: Argv) =>
      accountOption(y)
        .positional("feedId", { describe: "Feed id (from engage:feeds)", type: "string" })
        .option("name", { describe: "New feed name (1-40 chars)", type: "string" })
        .option("keyword", {
          describe: "Replace the feed's keywords (repeat the flag, 1-5)",
          type: "string",
          array: true,
        })
        .option("x-list", { describe: "Point the feed at this X list id or link", type: "string" })
        .option("list-id", { describe: "Point the feed at this contact list (from lists:list)", type: "string" })
        .example('$0 engage:feeds:update <feed-id> --name "AI builders"', "Rename a feed")
        .epilogue("Change one source at a time; a feed may change type and keeps its id."),
    run(engageFeedsUpdate)
  )
  .command(
    "engage:feeds:delete <feedId>",
    "Delete an Engage feed (if it was the open one, the first remaining feed takes over)",
    (y: Argv) =>
      accountOption(y).positional("feedId", { describe: "Feed id (from engage:feeds)", type: "string" }),
    run(engageFeedsDelete)
  )
  .command(
    "engage:reply-draft",
    "Draft one reply to a post, in your voice (nothing is posted; costs AI credits)",
    (y: Argv) =>
      accountOption(y)
        .option("post", {
          describe: "X post id to reply to; the API reads it live (costs one live lookup). Use instead of --text",
          type: "string",
        })
        .option("text", { describe: "The post's text, supplied by you. Use instead of --post", type: "string" })
        .option("author", { describe: "The author's display name, with --text", type: "string" })
        .option("handle", { describe: "The author's @handle without the @, with --text", type: "string" })
        .option("thoughts", {
          describe: "What you want the reply to convey (max 2000 chars)",
          type: "string",
        })
        .option("tone", {
          describe: "Register for the reply",
          type: "string",
          choices: ["engaging", "humorous", "creative", "sarcastic", "inspirational", "concise"],
        })
        .example('$0 engage:reply-draft --post 1234567890 --thoughts "agree, and add that we saw the same thing"', "Draft a reply to a real post")
        .example('$0 engage:reply-draft --text "hot take about pricing" --handle levelsio --tone concise', "Draft from text you paste in")
        .epilogue(
          "Provide exactly one of --post or --text. The draft is TEXT: nothing is posted or sent, a person reviews it and posts it."
        ),
    run(engageReplyDraft)
  )
  .command(
    "engage:mentions",
    "The posts @-mentioning you right now, each with the post it replies to",
    (y: Argv) =>
      accountOption(y)
        .option("sort", {
          describe: "latest (default, newest first) or top (most engaged first)",
          type: "string",
          choices: ["latest", "top"],
        })
        .option("include-replied", {
          describe: "Keep mentions you already replied to on X, flagged replied",
          type: "boolean",
        })
        .option("cursor", {
          describe: "next_cursor from the previous call, to read the next page",
          type: "string",
        })
        .example("$0 engage:mentions --sort top", "The most engaged mentions first")
        .epilogue(
          "Reads X live and costs 3 of your daily feed fetches per call, so read a page and work from it rather than polling. Page with --cursor."
        ),
    run(engageMentions)
  )
  .command(
    "audience:list <kind>",
    "A page of your followers, following, repliers or reposters",
    (y: Argv) =>
      accountOption(y)
        .positional("kind", {
          describe: "followers, following, repliers or reposters",
          type: "string",
          choices: ["followers", "following", "repliers", "reposters"],
        })
        .option("cursor", {
          describe: "next_cursor from the previous call, to read the next page",
          type: "string",
        })
        .option("limit", { describe: "People per page (1-100, default 50)", type: "number" })
        .example("$0 audience:list followers --limit 100", "The first 100 followers")
        .epilogue(
          "These are the four system lists in the app's Contacts tab; lists:members does not serve them. Paging is by cursor, not page number, and meta.synced_count is the size of the whole list. Repliers and reposters cover a rolling 90 days."
        ),
    run(audienceList)
  )
  .command(
    "scheduled:list",
    "List drafts and the scheduled queue",
    (y: Argv) =>
      paginationOptions(accountOption(y))
        .option("status", {
          describe: "Comma list of: draft, scheduled, sent, error",
          type: "string",
        })
        .option("tags", {
          describe: "Comma list of tag ids (from tags:list); posts matching ANY of them",
          type: "string",
        })
        .option("from", { describe: "Scheduled-time lower bound (UTC ISO-8601)", type: "string" })
        .option("to", { describe: "Scheduled-time upper bound (UTC ISO-8601)", type: "string" }),
    run(scheduledList)
  )
  .command(
    "media:upload <file>",
    "Upload a local image (JPG, PNG, WEBP, GIF) and print its object_key for --media",
    (y: Argv) =>
      y
        .positional("file", { describe: "Path to the image file (max 5MB; GIF 15MB)", type: "string" })
        .example("$0 media:upload ./chart.png", "Upload an image")
        .example('KEY=$($0 media:upload ./chart.png | jq -r .object_key); $0 scheduled:create --text "Post" --media "$KEY"', "Upload, then attach"),
    run(mediaUpload)
  )
  .command(
    "scheduled:create",
    "Create a draft (no --at) or scheduled post; repeat --part for a thread",
    (y: Argv) =>
      advancedSettingsOptions(accountOption(y))
        .option("text", { describe: "Text for a single post", type: "string" })
        .option("part", {
          describe: "Thread part text (repeat the flag, 1-25 parts, in order)",
          type: "string",
          array: true,
        })
        .option("media", {
          describe: "Comma list of image object_keys (from media:upload) to attach; single-post form only (max 4 images or 1 GIF). Without --text it makes a media-only post",
          type: "string",
        })
        .option("alt-text", {
          describe: "Accessibility description for the attached image (single --media key only, max 1000 chars)",
          type: "string",
        })
        .option("parts-json", {
          describe: 'Full parts array as JSON for threads with media or quotes: [{"text":"...","media":[{"object_key":"...","alt_text":"..."}],"quote":{"post":"<url|id>","video_only":true}}]',
          type: "string",
        })
        .option("quote-post", {
          describe: "Quote another X post (URL or numeric id) on the first part. Use --parts-json with a quote per part to quote from other parts",
          type: "string",
        })
        .option("quote-video-only", {
          describe: "With --quote-post: post only the quoted post's video, with a \"From <display name>\" chip (the post must contain a video; with your own media attached X shows the full quote instead)",
          type: "boolean",
        })
        .option("at", {
          describe:
            "Schedule time: UTC ISO-8601 with explicit Z or offset, at least 60s in the future. Omit to create a draft.",
          type: "string",
        })
        .option("title", { describe: "Draft title (max 300 chars, shown in the SuperX app, never posted)", type: "string" })
        .option("scratchpad", { describe: "Private working notes (max 30000 chars, never posted)", type: "string" })
        .option("tag", {
          describe: "Tag id to assign (repeat the flag, max 20; ids from tags:list)",
          type: "string",
          array: true,
        })
        .option("idempotency-key", {
          describe: "Idempotency-Key header (max 64 chars); retries with the same key return the original result",
          type: "string",
        })
        .example('$0 scheduled:create --text "Hello"', "Create a draft")
        .example('$0 scheduled:create --text "Hello" --at "2026-08-01T15:00:00Z"', "Schedule a post")
        .example('$0 scheduled:create --part "1/ Hook" --part "2/ Detail" --part "3/ CTA"', "Draft a 3-part thread")
        .example('$0 scheduled:create --text "Hello" --title "Launch teaser" --tag abc123', "Draft with a title and a tag")
        .example('$0 scheduled:create --text "Chart of the week" --media "<object_key>" --alt-text "Revenue chart"', "Draft with an image")
        .example('$0 scheduled:create --media "<object_key>"', "Draft an image-only post (no text)")
        .example('$0 scheduled:create --text "This is the one" --quote-post https://x.com/benjitaylor/status/2107973656098033792 --quote-video-only', "Draft a video-only quote")
        .example('$0 scheduled:create --text "Hello" --at "2026-08-01T15:00:00Z" --auto-retweet 6 --auto-retweet-remove 4', "Schedule with an auto retweet")
        .example('$0 scheduled:create --text "Hello" --at "2026-08-01T15:00:00Z" --no-auto-retweet --no-auto-plug', "Schedule with your defaults off for this post"),
    run(scheduledCreate)
  )
  .command(
    "scheduled:update <id>",
    "Edit a draft or scheduled post; only the flags you pass change",
    (y: Argv) =>
      advancedSettingsOptions(accountOption(y))
        .positional("id", { describe: "Post id (from scheduled:list or scheduled:create)", type: "string" })
        .option("text", { describe: "Replacement text for a single post", type: "string" })
        .option("part", {
          describe: "Replacement thread part text (repeat the flag, 1-25 parts, in order)",
          type: "string",
          array: true,
        })
        .option("media", {
          describe: "Comma list of image object_keys to attach with --text (full replace: re-list existing keys to keep them; --text without --media removes the post's media; --text \"\" with --media makes the post media-only)",
          type: "string",
        })
        .option("alt-text", {
          describe: "Accessibility description for the attached image (single --media key only, max 1000 chars)",
          type: "string",
        })
        .option("parts-json", {
          describe: 'Full replacement parts array as JSON: [{"text":"...","media":[{"object_key":"..."}],"quote":{"post":"<url|id>"}}]. Leaving quote out of a part keeps its current quote; "quote": null removes it',
          type: "string",
        })
        .option("quote-post", {
          describe: "Set the quote on the first part (URL or numeric id of an X post). Needs --text, --part or --parts-json, since parts are replaced. Without it the post keeps its current quote",
          type: "string",
        })
        .option("quote-video-only", {
          describe: "With --quote-post: post only the quoted post's video, with a \"From <display name>\" chip (the post must contain a video)",
          type: "boolean",
        })
        .option("at", {
          describe:
            "New schedule time (UTC ISO-8601 with explicit Z or offset). On its own it never schedules a draft; add --status scheduled.",
          type: "string",
        })
        .option("status", {
          describe: "Explicit transition; scheduled needs a future time (via --at or already set). Moving a scheduled post to draft re-points scheduled posts that quote it to the post it quoted when that is one of your own posts (still scheduled earlier, or already published); otherwise they lose the quote",
          type: "string",
          choices: ["draft", "scheduled"],
        })
        .option("title", { describe: "New draft title (max 300 chars)", type: "string" })
        .option("clear-title", { describe: "Remove the title", type: "boolean" })
        .option("scratchpad", { describe: "New private notes (max 30000 chars)", type: "string" })
        .option("clear-scratchpad", { describe: "Remove the notes", type: "boolean" })
        .option("tag", {
          describe: "Replacement tag id set (repeat the flag, max 20; replaces ALL current tags)",
          type: "string",
          array: true,
        })
        .option("clear-tags", { describe: "Remove all tags", type: "boolean" })
        .example('$0 scheduled:update abc123 --title "Better hook"', "Retitle a draft, everything else untouched")
        .example('$0 scheduled:update abc123 --at "2026-08-01T15:00:00Z" --status scheduled', "Promote a draft to the queue")
        .example('$0 scheduled:update abc123 --status draft', "Pull a post back to drafts (quota refunds)")
        .example('$0 scheduled:update abc123 --auto-delete 8 --auto-delete-threshold 500', "Add an auto delete to the post")
        .example('$0 scheduled:update abc123 --no-auto-retweet', "Remove the post's auto retweet")
        .example('$0 scheduled:update abc123 --text "" --media "<object_key>"', "Make the post image-only (removes its text)")
        .example('$0 scheduled:update abc123 --text "Watch this" --quote-post https://x.com/benjitaylor/status/2107973656098033792', "Replace the text and quote a post"),
    run(scheduledUpdate)
  )
  .command(
    "scheduled:delete <id>",
    "Delete a draft or scheduled post by id. Scheduled posts that quote it are re-pointed to the post it quoted when that is one of your own posts (still scheduled earlier, or already published); otherwise they lose the quote",
    (y: Argv) => y.positional("id", { describe: "Post id (from scheduled:list or scheduled:create)", type: "string" }),
    run(scheduledDelete)
  )
  .command(
    "posts:publish",
    "Publish a post or thread to X RIGHT NOW (irreversible; --idempotency-key required)",
    (y: Argv) =>
      advancedSettingsOptions(accountOption(y))
        .option("text", { describe: "Text for a single post", type: "string" })
        .option("part", {
          describe: "Thread part text (repeat the flag, 1-25 parts, in order)",
          type: "string",
          array: true,
        })
        .option("media", {
          describe: "Comma list of image object_keys (from media:upload) to attach; single-post form only (max 4 images or 1 GIF). Without --text it makes a media-only post",
          type: "string",
        })
        .option("alt-text", {
          describe: "Accessibility description for the attached image (single --media key only, max 1000 chars)",
          type: "string",
        })
        .option("parts-json", {
          describe: 'Full parts array as JSON for threads with media or quotes: [{"text":"...","media":[{"object_key":"...","alt_text":"..."}],"quote":{"post":"<url|id>","video_only":true}}]',
          type: "string",
        })
        .option("quote-post", {
          describe: "Quote another X post (URL or numeric id) on the first part. Use --parts-json with a quote per part to quote from other parts",
          type: "string",
        })
        .option("quote-video-only", {
          describe: "With --quote-post: post only the quoted post's video, with a \"From <display name>\" chip (the post must contain a video; with your own media attached X shows the full quote instead)",
          type: "boolean",
        })
        .option("tag", {
          describe: "Tag id to assign (repeat the flag, max 20; ids from tags:list)",
          type: "string",
          array: true,
        })
        .option("idempotency-key", {
          describe: "REQUIRED (max 64 chars). Reuse the SAME key when retrying so a timed-out call cannot post twice; use a new key only for new content",
          type: "string",
        })
        .example('$0 posts:publish --text "Shipping now." --idempotency-key launch-2026-09-07', "Publish a single post")
        .example('$0 posts:publish --part "1/ Hook" --part "2/ Detail" --idempotency-key thread-42', "Publish a thread")
        .example('$0 posts:publish --media "<object_key>" --idempotency-key gif-2026-10-03', "Publish an image-only post")
        .example('$0 posts:publish --text "This is the one" --quote-post https://x.com/benjitaylor/status/2107973656098033792 --quote-video-only --idempotency-key quote-2026-10-08', "Publish a video-only quote")
        .example('$0 posts:publish --text "Shipping now." --auto-retweet 6 --idempotency-key launch-2026-09-07', "Publish with an auto retweet"),
    run(postsPublish)
  )
  .command(
    "scheduled:bulk-retime",
    "Move up to 500 queued posts to new times in one transaction",
    (y: Argv) =>
      accountOption(y)
        .option("moves-json", {
          describe: 'Moves as JSON: [{"id":"abc","scheduled_for":"2026-09-08T15:00:00Z"}] (max 500, each time 60s+ ahead)',
          type: "string",
        })
        .example('$0 scheduled:bulk-retime --moves-json \'[{"id":"abc","scheduled_for":"2026-09-08T15:00:00Z"}]\'', "Retime one queued post"),
    run(scheduledBulkRetime)
  )
  .command(
    "scheduled:bulk-auto-retweet",
    "Turn Auto Retweet on for up to 100 queued posts that do not have it yet",
    (y: Argv) =>
      accountOption(y)
        .option("ids", { describe: "Comma list of post ids (max 100, from scheduled:list)", type: "string" })
        .option("auto-retweet", { describe: "Retweet each post this many hours after it goes live (1-12), required" })
        .option("auto-retweet-remove", { describe: "Remove the retweet this many hours later (1-12)" })
        .example('$0 scheduled:bulk-auto-retweet --ids abc,def --auto-retweet 6', "Auto retweet two queued posts after 6 hours"),
    run(scheduledBulkAutoRetweet)
  )
  .command(
    "scheduled:bulk-delete",
    "Delete up to 100 QUEUED posts and refund their post quota (sent posts and drafts are left alone). Scheduled posts that quote them are re-pointed to the post each one quoted when that is one of your own posts (still scheduled earlier, or already published); otherwise they lose the quote",
    (y: Argv) =>
      accountOption(y)
        .option("ids", { describe: "Comma list of post ids (max 100, from scheduled:list)", type: "string" })
        .example('$0 scheduled:bulk-delete --ids abc,def', "Delete two queued posts"),
    run(scheduledBulkDelete)
  )
  .command(
    "plug-templates:list",
    "List your auto-plug reply templates (id, text, has_media) for --auto-plug",
    (y: Argv) => accountOption(y),
    run(plugTemplatesList)
  )
  .command(
    "context:get",
    "Show the account's Context settings: profile description, interests, rules, reply settings, favorite creators, style guide, products",
    (y: Argv) => accountOption(y),
    run(contextGet)
  )
  .command(
    "context:set",
    "Edit Context settings; only the flags you pass change (string flags: \"\" clears; lists fully replace)",
    (y: Argv) =>
      accountOption(y)
        .option("profile-description", {
          describe: 'Who you are and what you do, grounds the AI voice (max 500 chars; "" clears)',
          type: "string",
        })
        .option("profile-description-enabled", {
          describe: "Use the profile description in AI writing (--no-profile-description-enabled turns it off)",
          type: "boolean",
        })
        .option("interests", {
          describe: 'Comma list of topics you want content about (max 30, each max 50 chars; replaces the stored list; "" clears)',
          type: "string",
        })
        .option("rules", {
          describe: 'SuperX rules the AI must follow on every surface (max 500 chars; "" clears)',
          type: "string",
        })
        .option("reply-rules", {
          describe: 'Custom instructions for AI-generated replies (max 500 chars; "" clears)',
          type: "string",
        })
        .option("reply-author-name", {
          describe: "Let AI replies address the post author by name (--no-reply-author-name turns it off)",
          type: "boolean",
        })
        .option("favorite-creators", {
          describe: 'Comma list of X usernames whose style inspires yours (max 3; replaces the stored list; "" clears)',
          type: "string",
        })
        .option("own-posts-as-examples", {
          describe: "Use your own posts as voice examples (--no-own-posts-as-examples turns it off)",
          type: "boolean",
        })
        .option("style-audience", {
          describe: 'Manual audience description that outranks the generated style guide (max 600 chars; "" reverts to generated)',
          type: "string",
        })
        .option("style-vocabulary", {
          describe: 'Manual vocabulary and style description that outranks the generated style guide (max 1000 chars; "" reverts to generated)',
          type: "string",
        })
        .example('$0 context:set --rules "Never use hashtags. Keep posts under 200 chars."', "Set your SuperX rules")
        .example('$0 context:set --interests "indie hacking,SaaS,AI agents"', "Replace your interests")
        .example('$0 context:set --favorite-creators "levelsio,marc_louvion"', "Set favorite creators")
        .example('$0 context:set --style-audience ""', "Revert to the generated audience description"),
    run(contextSet)
  )
  .command(
    "context:products",
    "List the account's products (used for product mentions in generated content)",
    (y: Argv) => accountOption(y),
    run(contextProducts)
  )
  .command(
    "context:products:set",
    "Add or edit ONE product by --url (creates it when new, cap 5) or --id",
    (y: Argv) =>
      accountOption(y)
        .option("id", { describe: "Product id (from context:products) to edit", type: "string" })
        .option("url", { describe: "Product http(s) url; creates the product when it does not exist", type: "string" })
        .option("name", { describe: 'Product name (max 200 chars; "" clears)', type: "string" })
        .option("description", { describe: 'What the product is (max 1000 chars; "" clears)', type: "string" })
        .option("positioning", { describe: 'Positioning and differentiation (max 2000 chars; "" clears)', type: "string" })
        .option("features", { describe: 'Key features (max 2000 chars; "" clears)', type: "string" })
        .option("updates", { describe: 'Recent updates worth mentioning (max 2000 chars; "" clears)', type: "string" })
        .example('$0 context:products:set --url "https://superx.so" --name "SuperX" --description "X growth platform"', "Add or edit a product by url")
        .example('$0 context:products:set --id 3 --updates "Shipped the public API"', "Update one field by id"),
    run(contextProductsSet)
  )
  .command(
    "context:products:delete <id>",
    "Remove a product by id (reversible by re-adding the same url)",
    (y: Argv) =>
      accountOption(y).positional("id", { describe: "Product id (from context:products)", type: "string" }),
    run(contextProductsDelete)
  )
  .command(
    "context:products:replace",
    "Replace the WHOLE product list with a JSON array (max 5); products missing from it are removed",
    (y: Argv) =>
      accountOption(y)
        .option("json", {
          describe: 'JSON array of products, e.g. \'[{"url":"https://superx.so","name":"SuperX"}]\' (\'[]\' removes every product)',
          type: "string",
          demandOption: true,
        })
        .example(
          `$0 context:products:replace --json '[{"url":"https://superx.so","name":"SuperX"}]'`,
          "Make SuperX the only product"
        )
        .epilogue(
          "CAUTION: this is a full replace by url. Read the current list with context:products first and send every product the account should keep; to change one product without touching the others, use context:products:set."
        ),
    run(contextProductsReplace)
  )
  .command(
    "context:regenerate-style-guide",
    "Rebuild the generated style guide from the account's recent posts (free, once an hour)",
    (y: Argv) =>
      accountOption(y)
        .example("$0 context:regenerate-style-guide", "Rewrite the guide for the main account")
        .epilogue(
          "Costs no AI credits. Your manual style-guide overrides (context:set --style-audience / --style-vocabulary) are left alone and keep outranking the generated guide. An account with fewer than 5 recent posts stored is read live, which draws on a platform-wide fair-use ceiling."
        ),
    run(contextRegenerateStyleGuide)
  )
  .command(
    "context:scrape-product <id>",
    "Re-read a saved product's page and refresh its stored details (free)",
    (y: Argv) =>
      accountOption(y)
        .positional("id", { describe: "Product id (from context:products)", type: "string" })
        .example("$0 context:scrape-product 3", "Refresh product 3 from its own url")
        .epilogue(
          "The url comes from the saved product, so change it with context:products:set first if it moved. Costs no AI credits, and runs on the account's allowance of 20 page reads a day, shared with the SuperX app."
        ),
    run(contextScrapeProduct)
  )
  .command(
    "queue:get",
    "Show the account's posting schedule: predefined time slots and the timezone they run in",
    (y: Argv) => accountOption(y),
    run(queueGet)
  )
  .command(
    "queue:set",
    "Change the posting schedule; changing the slots also re-flows queued posts onto them",
    (y: Argv) =>
      accountOption(y)
        .option("slots-json", {
          describe:
            'JSON array of slots, e.g. \'[{"time":"09:00","days":[1,3,5]}]\' (0 = Sunday; max 50, one entry per time; replaces the stored slots; \'[]\' clears them)',
          type: "string",
        })
        .option("timezone", {
          describe: 'IANA timezone the slot times run in, e.g. "Europe/London" (changing only this never moves queued posts)',
          type: "string",
        })
        .example(
          `$0 queue:set --slots-json '[{"time":"09:00","days":[1,2,3,4,5]},{"time":"17:30","days":[1,3,5]}]'`,
          "Replace the posting slots and re-flow the queue"
        )
        .example('$0 queue:set --timezone "Europe/London"', "Change the posting timezone without moving posts")
        .example(`$0 queue:set --slots-json '[]'`, "Clear every predefined slot")
        .epilogue(
          "Changing the timezone and the slots in one call usually moves nothing, because the existing posts were placed under the old timezone; to re-flow them, change the timezone first, then send the slots in a second call."
        ),
    run(queueSet)
  )
  .command("tags:list", "List your tags (id, name, color)", {}, run(tagsList))
  .command(
    "tags:create <name>",
    "Create a tag",
    (y: Argv) =>
      y
        .positional("name", { describe: "Tag name (1-40 chars, unique)", type: "string" })
        .option("color", {
          describe: "Palette color name (default blue): rose, amber, lime, emerald, teal, cyan, blue, indigo, violet, fuchsia, slate, stone",
          type: "string",
        })
        .example('$0 tags:create "Launch week" --color amber', "Create an amber tag"),
    run(tagsCreate)
  )
  .command(
    "tags:update <id>",
    "Rename and/or recolor a tag",
    (y: Argv) =>
      y
        .positional("id", { describe: "Tag id (from tags:list)", type: "string" })
        .option("name", { describe: "New name (1-40 chars, unique)", type: "string" })
        .option("color", { describe: "New palette color name", type: "string" }),
    run(tagsUpdate)
  )
  .command(
    "tags:delete <id>",
    "Delete a tag (it is removed from every post that carries it)",
    (y: Argv) => y.positional("id", { describe: "Tag id (from tags:list)", type: "string" }),
    run(tagsDelete)
  )
  .command(
    "articles:list",
    "List X Articles (long-form posts)",
    (y: Argv) =>
      paginationOptions(accountOption(y)).option("status", {
        describe: "Comma list of: draft, scheduled, publishing, published, failed",
        type: "string",
      }),
    run(articlesList)
  )
  .command(
    "articles:get <id>",
    "Get one article with its body as markdown",
    (y: Argv) => y.positional("id", { describe: "Article id (from articles:list)", type: "string" }),
    run(articlesGet)
  )
  .command(
    "articles:create",
    "Create an article draft; body via --content, --file, or piped stdin (markdown)",
    (y: Argv) =>
      accountOption(y)
        .option("title", { describe: "Article title (1-300 chars)", type: "string", demandOption: true })
        .option("content", { describe: "Body as inline markdown", type: "string" })
        .option("file", { describe: "Path to a markdown file with the body", type: "string" })
        .example('$0 articles:create --title "My article" --file draft.md', "Draft from a markdown file")
        .example('cat draft.md | $0 articles:create --title "My article"', "Draft from piped stdin"),
    run(articlesCreate)
  )
  .command(
    "articles:update <id>",
    "Edit an article; only the flags you pass change",
    (y: Argv) =>
      y
        .positional("id", { describe: "Article id (from articles:list)", type: "string" })
        .option("title", { describe: "New title (1-300 chars)", type: "string" })
        .option("content", { describe: "Replacement body as inline markdown", type: "string" })
        .option("file", { describe: "Path to a markdown file with the replacement body", type: "string" })
        .option("cover-url", { describe: "http(s) image URL to set as the cover", type: "string" })
        .option("clear-cover", { describe: "Remove the cover image", type: "boolean" }),
    run(articlesUpdate)
  )
  .command(
    "articles:delete <id>",
    "Delete an article (scheduled articles refund their quota)",
    (y: Argv) => y.positional("id", { describe: "Article id", type: "string" }),
    run(articlesDelete)
  )
  .command(
    "articles:publish <id>",
    "Publish an article to X NOW (irreversible, spends quota, needs X Premium)",
    (y: Argv) => y.positional("id", { describe: "Article id", type: "string" }),
    run(articlesPublish)
  )
  .command(
    "articles:schedule <id>",
    "Schedule (or reschedule) an article",
    (y: Argv) =>
      y
        .positional("id", { describe: "Article id", type: "string" })
        .option("at", {
          describe: "UTC ISO-8601 with explicit Z or offset, more than 2 minutes in the future",
          type: "string",
          demandOption: true,
        })
        .example('$0 articles:schedule abc123 --at "2026-08-01T15:00:00Z"', "Queue an article"),
    run(articlesSchedule)
  )
  .command(
    "articles:unschedule <id>",
    "Pull a scheduled article back to draft (quota refunds)",
    (y: Argv) => y.positional("id", { describe: "Article id", type: "string" }),
    run(articlesUnschedule)
  )
  .command(
    "articles:cover-styles",
    "List the article cover styles saved in the SuperX app (ids for --style-id)",
    (y: Argv) => accountOption(y),
    run(articlesCoverStyles)
  )
  .command(
    "articles:cover <id>",
    "Generate an AI cover for an article (60-100s, spends AI credits)",
    (y: Argv) =>
      y
        .positional("id", { describe: "Article id (needs a title)", type: "string" })
        .option("style", { describe: "Style description steering the artwork (max 8000 chars)", type: "string" })
        .option("style-id", {
          describe: "Saved cover style id (from articles:cover-styles); not with --style",
          type: "string",
        })
        .option("attach", {
          describe: "Attach the result as the article's cover (use --no-attach to skip)",
          type: "boolean",
          default: true,
        })
        .example("$0 articles:cover abc123 --style-id sty_9f2", "Generate in a saved style"),
    run(articlesCover)
  )
  .command(
    "dm:campaign",
    "Queue direct messages to a list of X users (nothing is sent by this command)",
    (y: Argv) =>
      accountOption(y)
        .option("recipients", {
          describe: 'JSON file of [{ "x_user_id", "handle"?, "name"?, "message"? }]; --recipients=- reads stdin',
          type: "string",
          demandOption: true,
        })
        .option("message", {
          describe: "The shared message (1-1000). [name], [first] and [handle] are filled per recipient",
          type: "string",
        })
        .option("spread", {
          describe: "Spread what today's allowance cannot hold over the coming days instead of skipping it",
          type: "boolean",
        })
        .option("idempotency-key", {
          describe: "Reuse the same key on a retry so one campaign is never queued twice",
          type: "string",
        })
        .example(
          '$0 dm:campaign --recipients people.json --message "Hey [first], loved your post"',
          "Queue a campaign from a file"
        )
        .epilogue(
          "NOTHING IS SENT BY THIS COMMAND. The messages go into your DM queue and the SuperX app sends them within your daily and monthly DM limits, so the reply is counts, not deliveries. People you messaged in the last 24 hours are skipped and your own account is never messaged. You are responsible for these messages under X's automation rules. Check your allowances with dm:limits and cancel the unsent ones with dm:cancel."
        ),
    run(dmCampaign)
  )
  .command(
    "dm:campaign-status <id>",
    "Show one campaign's status counts and its individual messages",
    (y: Argv) =>
      accountOption(
        y.positional("id", { describe: "Campaign id (from dm:campaign)", type: "string" })
      ),
    run(dmCampaignStatus)
  )
  .command(
    "dm:cancel <id>",
    "Cancel a campaign's unsent messages (sent ones cannot be recalled)",
    (y: Argv) =>
      accountOption(
        y.positional("id", { describe: "Campaign id (from dm:campaign)", type: "string" })
      ),
    run(dmCancel)
  )
  .command(
    "dm:queue",
    "List the account's queued and recently sent direct messages",
    (y: Argv) =>
      accountOption(y)
        .option("limit", { describe: "Rows per page (max 200, default 50)", type: "number" })
        .option("offset", { describe: "Rows to skip", type: "number" })
        .option("status", {
          describe: "Only rows in this state",
          type: "string",
          choices: ["pending", "sending", "sent", "failed", "skipped"],
        })
        .option("campaign", { describe: "Only rows from this campaign id", type: "string" })
        .example("$0 dm:queue --status pending", "What is still waiting to go out"),
    run(dmQueue)
  )
  .command(
    "dm:limits",
    "Show the account's DM allowances and how much of each is used (free)",
    (y: Argv) => accountOption(y),
    run(dmLimits)
  )
  .command(
    "skills:list",
    "List the SuperX skills bundled with this package (no auth needed)",
    (y: Argv) =>
      y
        .example("$0 skills:list", "Every skill's id, name and category as JSON")
        .epilogue(
          "Each skill's recipe is at <skills_dir>/<id>/recipe.md and its app card at card.json. Install the skill for your agent with skills:install."
        ),
    run(skillsList)
  )
  .command(
    "skills:install",
    "Install the bundled SuperX skill where your agent looks for skills",
    (y: Argv) =>
      y
        .option("target", {
          describe:
            "Where to install: claude (~/.claude/skills), agents (~/.agents/skills), openclaw (~/.openclaw/skills), all. Default: claude + agents, plus openclaw when ~/.openclaw exists",
          type: "string",
          choices: ["claude", "agents", "openclaw", "all"],
        })
        .option("project", {
          describe: "Install into the current directory (.claude/skills, .agents/skills, skills) instead of your home directory",
          type: "boolean",
        })
        .option("copy", {
          describe: "Copy the files instead of symlinking them (also the automatic fallback when a symlink is refused)",
          type: "boolean",
        })
        .example("$0 skills:install", "Symlink the skill into ~/.claude/skills and ~/.agents/skills")
        .example("$0 skills:install --project --copy", "Copy it into this repo for everyone working in it")
        .epilogue(
          "Re-running is safe: an install that already points at this package is left alone. Nothing runs on npm install; this command is the only thing that writes outside the package."
        ),
    run(skillsInstall)
  )
  .command("plans", "Show SuperX plans, prices and buy links (no auth needed)", {}, run(plans))
  .command("docs", "Print the SuperX API quickstart (markdown, no auth needed)", {}, run(docs))
  .demandCommand(1, "Specify a command. Run: superx --help")
  .strict()
  .help()
  .alias("h", "help")
  .version()
  .wrap(Math.min(100, process.stdout.columns || 100))
  .fail((msg, err) => {
    if (err) throw err;
    note(msg || "Invalid usage. Run: superx --help");
    process.exit(1);
  })
  .parse();
