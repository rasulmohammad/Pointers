import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CreateAccountForm, LogInForm } from "./AuthForms";

const noop = () => {};

describe("CreateAccountForm", () => {
  const html = renderToStaticMarkup(<CreateAccountForm onSubmit={noop} onLogIn={noop} onBack={noop} />);

  it("shows the heading and lead", () => {
    expect(html).toMatch(/<h1[^>]*>Create your account<\/h1>/);
    expect(html).toContain("Takes under a minute.");
  });

  it("shows labeled fields with autocomplete", () => {
    expect(html).toMatch(/<label[^>]*>Name<\/label>/);
    expect(html).toMatch(/<label[^>]*>Email<\/label>/);
    expect(html).toMatch(/<label[^>]*>Password<\/label>/);
    expect(html).toMatch(/autocomplete="new-password"/i);
    expect(html).toContain('type="email"');
    expect(html).toContain('placeholder="8 characters or more"');
  });

  it("has a back button and the log in link", () => {
    expect(html).toContain('aria-label="Back"');
    expect(html).toContain("Have an account?");
    expect(html).toMatch(/>Log in<\/button>/);
    expect(html).toMatch(/>Create account<\/button>/);
  });

  it("has no alert without an error", () => expect(html).not.toContain('role="alert"'));

  it("shows the error prop in an alert", () => {
    const withError = renderToStaticMarkup(
      <CreateAccountForm onSubmit={noop} onLogIn={noop} onBack={noop} error="That email already has an account." />,
    );
    expect(withError).toMatch(/role="alert"[\s\S]*That email already has an account\./);
  });

  it("disables submit when busy", () => {
    const busy = renderToStaticMarkup(<CreateAccountForm onSubmit={noop} onLogIn={noop} onBack={noop} busy />);
    expect(busy).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });
});

describe("LogInForm", () => {
  const html = renderToStaticMarkup(<LogInForm onSubmit={noop} onCreateAccount={noop} onBack={noop} />);

  it("shows the heading and fields", () => {
    expect(html).toMatch(/<h1[^>]*>Welcome back<\/h1>/);
    expect(html).toMatch(/<label[^>]*>Email<\/label>/);
    expect(html).toMatch(/<label[^>]*>Password<\/label>/);
    expect(html).not.toMatch(/<label[^>]*>Name<\/label>/);
    expect(html).toMatch(/autocomplete="current-password"/i);
  });

  it("has the submit and create account link", () => {
    expect(html).toMatch(/>Log in<\/button>/);
    expect(html).toContain("New here?");
    expect(html).toMatch(/>Create account<\/button>/);
  });

  it("shows the error prop in an alert", () => {
    const withError = renderToStaticMarkup(
      <LogInForm onSubmit={noop} onCreateAccount={noop} onBack={noop} error="Email or password is wrong." />,
    );
    expect(withError).toMatch(/role="alert"[\s\S]*Email or password is wrong\./);
  });
});
