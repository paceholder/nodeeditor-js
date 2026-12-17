import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const release = readFileSync(".github/workflows/release.yml", "utf8");
const pages = readFileSync(".github/workflows/pages.yml", "utf8");

describe("workflows", () => {
  it("every third-party action is pinned to a full commit with the version in a comment", () => {
    for (const text of [ci, release, pages]) {
      const uses = text.split("\n").filter((l) => /^\s*-?\s*uses:/.test(l));
      expect(uses.length).toBeGreaterThan(0);
      for (const line of uses) {
        expect(line, line).toMatch(/uses: \S+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
      }
    }
  });

  it("the browser tests run on the runner's installed Chrome, and a failure fails the check", () => {
    expect(ci).toMatch(
      /^ {2}browser-chrome:\n(?: {4}#.*\n)* {4}runs-on: ubuntu-latest$/m,
    );
    expect(ci).toMatch(/^ {6}- run: npm run test:browser$/m);
  });

  it("the check workflow can only read repository contents", () => {
    expect(ci).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(ci).not.toMatch(/write/);
  });

  it("the release runs in the protected release environment", () => {
    expect(release).toMatch(/^ {4}environment: release$/m);
  });

  it("the release refuses a tagged commit that is not on main", () => {
    expect(release).toContain("merge-base --is-ancestor");
    expect(release).toContain("origin/main");
  });

  it("the release refuses a tag that differs from the package version", () => {
    expect(release).toContain("require('./package.json').version");
    expect(release).toContain('[ "$GITHUB_REF_NAME" != "$version" ]');
    expect(release).toMatch(/does not equal package\.json version/);
  });

  it("the release installs one exact npm version", () => {
    expect(release).toMatch(/npm install -g npm@\d+\.\d+\.\d+$/m);
  });

  it("the release stages the version for a maintainer's approval and never publishes directly", () => {
    expect(release).toMatch(/^ {6}- run: npm stage publish /m);
    expect(release).toContain("npm stage publish --provenance");
    expect(release).not.toMatch(/run: npm publish/);
  });

  it("a version with a pre-release part is staged under the next dist-tag", () => {
    expect(release).toMatch(/\*-\*\) echo "tag=next"/);
    expect(release).toContain('--tag "$DIST_TAG"');
  });

  it("the live demo site is built and deployed on every push to main", () => {
    expect(pages).toMatch(/^ {2}push:\n {4}branches: \["main"\]$/m);
    expect(pages).toMatch(/^ {6}- run: npm run demo:site$/m);
    expect(pages).toMatch(
      /upload-pages-artifact@\S+[^\n]*\n {8}with:\n {10}path: demo-dist$/m,
    );
    expect(pages).toContain("actions/deploy-pages@");
  });

  it("a pull request only builds the live demo site and deploys nothing", () => {
    expect(pages).toMatch(/^ {2}pull_request:\n {4}branches: \["main"\]$/m);
    expect(pages).toMatch(
      /^ {2}deploy:\n {4}if: github\.event_name != 'pull_request'$/m,
    );
  });

  it("the live demo site builds with read access only, and only the deploy job may write to Pages and request an identity token", () => {
    expect(pages).toMatch(/^permissions:\n {2}contents: read\n/m);
    const deploy = pages.slice(pages.indexOf("\n  deploy:"));
    const build = pages.slice(
      pages.indexOf("\n  build:"),
      pages.indexOf("\n  deploy:"),
    );
    expect(build).not.toMatch(/permissions|write/);
    expect(deploy).toMatch(
      /^ {4}permissions:\n {6}pages: write\n {6}id-token: write\n {4}environment:/m,
    );
    expect(pages.match(/: write/g)).toHaveLength(2);
  });
});
