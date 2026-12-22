# Roadmap

Updated 2026-12-22. Steps follow their dependencies, not fixed dates: a step starts when the one before it has proven its result. Current results are in [BUILD-STATUS.md](BUILD-STATUS.md).

## Overview

![Roadmap: the foundation is finished; next come opening the store, dependable service, growth to 100,000 people and growth to more than one million people at once.](images/roadmap.png)

| Stage | Goal | Status |
|---|---|---|
| Foundation | Storefront, assistant, merchant app, releases, recovery | Done, 22 December 2026 |
| 1. Open the store | First real customers | Next; needs the client's product and business decisions |
| 2. Dependable service | 99.9% uptime, measured | Outside check tested; second server planned |
| 3. Growth to 10k, then 100k | 10,000 and then 100,000 people active at once, each measured | Planned |
| 4. Growth to 1M+ | More than a million active at once, two or more regions | Planned |
| 5. More ways to sell | Subscriptions, company sales, regional markets | Planned, chosen per client |

## 1. Open the store

| Work | Proof that it is done |
|---|---|
| Product approval: materials, safety, stock, prices, claims | Signed product file for each item |
| Seller details, delivery, returns, tax, support contact | Approved policy pages |
| Legal decisions for the actual countries and data | Every row of the [launch register](PRODUCTION-APPLICABILITY.md) decided by a named person |
| Client's own store and inbox connected | Real test order, one refund, one reply, correct records |
| Permanent email access | Google's verification of the email connection finished |
| Outside security test | No open serious finding |
| A daily screen-reader user tries the shop | Findings fixed or listed |

## 2. Dependable service

| Work | Proof that it is done |
|---|---|
| Measure every main journey from outside for 30 days | Published uptime with gaps counted as unknown |
| Second independent server behind a health-checked balancer | One server is stopped and the shop stays open |
| Central logs, metrics and alerts with a named person on duty | A planned failure reaches that person in time |
| Restore on a brand-new server | Measured recovery time and data loss |

## 3. Growth to 10k, then 100k active people

| Work | Proof that it is done |
|---|---|
| CDN caching of public pages, never of private ones | Cache tests, and server load at the planned level |
| Measure how much one storefront server can carry | Repeatable load report |
| Move the assistant to a shared database with a durable queue | No lost, doubled or mixed-up records while a server is stopped |
| Durable queue for Shopify's messages | No lost or doubled message in a burst test |
| Limits per client for AI use | One busy client cannot slow another |

## 4. Growth to 1M+ active people

| Work | Proof that it is done |
|---|---|
| Servers in the US and EU with automatic failover | One region is switched off in a test |
| Data location rules per region | Written and checked for each kind of data |
| Capacity agreed with Shopify, Cloudflare and the AI provider | Written limits above the planned peak |
| Shared load test before each large sale | Result published with setup, speed, errors and cost |

The numbers behind stages 3 and 4 are in [SCALABILITY.md](SCALABILITY.md), the uptime rules in [RELIABILITY.md](RELIABILITY.md).

## 5. More ways to sell

Chosen per client, each with its own specification, cost approval and tests: subscriptions, company price lists, regional markets and languages, checkout extensions, affiliate links, expert consultations, AI-ranked recommendations and sales reporting.

## Rules for every step

- Paid services start only after the owner approves the price.
- A result is published with its limits. Plans are never described as results.
- Security, privacy and accessibility checks run before each release, not after.
