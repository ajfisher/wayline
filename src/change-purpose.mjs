// First matching rule wins. Roles remain independent hints; a policy/intent
// match flags a candidate touchpoint without interpreting the change.
const purposeRules = [
  ['tests', 'Tests and fixtures', /(?:^|\/)(?:tests?|fixtures?|__tests__|__fixtures__|__mocks__)\/|(?:^|\/)(?:test_[^/]+|[^/]+_test)\.[^/]+$|\.(?:test|spec)\.[^/]+$/i],
  ['policy-intent', 'Policy and intent candidates', /(?:^|\/)(?:AGENTS|CLAUDE|INTENT|DECISIONS)\.md$|(?:^|\/)(?:adr|adrs|policies)(?:\/|$)|(?:^|\/)(?:(?:architecture-)?decision-records|docs?(?:\/architecture)?\/decisions)\/|^decisions\/|^\.github\/(?:copilot-instructions\.md|review-policy\.ya?ml)$|(?:^|\/)(?:[^/]+[-_])?policy\.(?:md|ya?ml|json|toml)$/i],
  ['ci-infrastructure', 'CI and infrastructure', /^\.github\/(?:workflows|actions)\/|^\.(?:circleci|buildkite)\/|(?:^|\/)(?:infra|infrastructure|terraform|k8s)\/|(?:^|\/)(?:Jenkinsfile|Dockerfile(?:\.[^/]+)?|Containerfile(?:\.[^/]+)?|(?:docker-)?compose\.ya?ml|azure-pipelines\.ya?ml|\.gitlab-ci\.ya?ml)$|\.tf(?:vars)?$/i],
  ['images', 'Images', /\.(?:avif|gif|ico|jpe?g|png|svg|tiff?|webp)$/i],
  ['design', 'Design assets', /\.(?:ai|fig|figma|penpot|psd|sketch|xd)$/i],
  ['scripts', 'Scripts and tooling', /(?:^|\/)(?:scripts|bin|tools)\/|(?:^|\/)(?:Makefile|Justfile)$|\.(?:sh|bash|zsh|ps1|bat|cmd)$/i],
  ['configuration', 'Configuration', /^\.wayline\/|(?:^|\/)(?:config|configs|configuration)\/|(?:^|\/)(?:package(?:-lock)?\.json|tsconfig(?:\.[^/]+)?\.json|pyproject\.toml|go\.(?:mod|sum)|Cargo\.(?:toml|lock)|Gemfile(?:\.lock)?|Pipfile(?:\.lock)?|requirements[^/]*\.txt|\.gitattributes|\.gitignore|\.editorconfig|\.env(?:\.[^/]+)?)$|(?:^|\/)[^/]*\.config\.[^/]+$|\.(?:ini|toml)$/i],
  ['documentation', 'Documentation', /^docs\/|\.(?:md|mdx|rst|adoc)$/i],
  ['source', 'Application and library source', /\.(?:c|cc|cpp|cs|css|go|h|hpp|html|java|[cm]?js|jsx|kt|php|py|rb|rs|scss|sql|svelte|swift|[cm]?ts|tsx|vue)$/i],
  ['unclassified', 'Unclassified', /./s],
];

export const changeCategories = purposeRules.map(([id, label]) => ({ id, label }));
export const categoryFor = (path) => purposeRules.find(([, , pattern]) => pattern.test(path))[0];
