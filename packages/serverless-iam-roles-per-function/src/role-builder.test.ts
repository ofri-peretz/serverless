/**
 * Regression tests for the role-builder bugs found in the v1.0.0 review.
 *
 * Bug 1 (BLOCKER): EventSourceMapping → role lookup used a prefix heuristic
 *   that mis-attributed roles when two function names share a prefix.
 *
 * Bug 2 (SERIOUS): cloned global role's `Policies[1..n]` were preserved on
 *   every per-function role, leaking unrelated inline policies.
 */

import { describe, expect, it } from 'vitest';
import InterlaceIamRolesPlugin from './index.js';
import { applyPerFunctionRoles } from './role-builder.js';
import type {
  AwsProvider,
  CloudFormationResource,
  CompiledCloudFormationTemplate,
  IamRoleProperties,
  ServerlessFunctionConfig,
  ServerlessInstance,
} from './framework.js';
import type { ResolvedSettings } from './types.js';

const DEFAULT_SETTINGS: ResolvedSettings = {
  global: {
    defaultInherit: false,
    suppressGlobalRole: false,
    requirePerFunctionRoles: false,
    consolidateIdenticalRoles: false,
    statementTemplates: {},
  },
};

// Mirrors the framework's transform: `myFn` → `MyFn`.
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function makeNaming(): AwsProvider['naming'] {
  return {
    getRoleLogicalId: () => 'IamRoleLambdaExecution',
    getNormalizedFunctionName: (n: string) => cap(n),
    getLambdaLogicalId: (n: string) => `${cap(n)}LambdaFunction`,
    getLogGroupName: (n: string) => `/aws/lambda/svc-stage-${n}`,
    getStackName: () => 'svc-stage',
    getRoleName: () => ({
      'Fn::Join': [
        '-',
        [{ Ref: 'ServiceName' }, 'stage', 'us-east-1', 'lambdaRole'],
      ],
    }),
  } as AwsProvider['naming'];
}

interface MakeServerlessOpts {
  functions: Record<string, ServerlessFunctionConfig>;
  globalRole?: CloudFormationResource;
  extraResources?: Record<string, CloudFormationResource>;
}

function makeServerless({
  functions,
  globalRole,
  extraResources = {},
}: MakeServerlessOpts): {
  serverless: ServerlessInstance;
  provider: AwsProvider;
  template: CompiledCloudFormationTemplate;
} {
  const naming = makeNaming();
  const Resources: Record<string, CloudFormationResource> = {
    IamRoleLambdaExecution: globalRole ?? {
      Type: 'AWS::IAM::Role',
      Properties: {
        RoleName: 'svc-stage-region-lambdaRole',
        AssumeRolePolicyDocument: { Version: '2012-10-17', Statement: [] },
        Policies: [
          {
            PolicyName: 'svc-stage-lambda',
            PolicyDocument: { Version: '2012-10-17', Statement: [] },
          },
        ],
        ManagedPolicyArns: [],
      } as IamRoleProperties,
    },
    ...extraResources,
  };
  for (const fnName of Object.keys(functions)) {
    Resources[naming.getLambdaLogicalId(fnName)] = {
      Type: 'AWS::Lambda::Function',
      Properties: {
        Role: { 'Fn::GetAtt': ['IamRoleLambdaExecution', 'Arn'] },
      },
    };
  }
  const template: CompiledCloudFormationTemplate = { Resources };
  const provider = {
    naming,
    getStage: () => 'stage',
    getRegion: () => 'us-east-1',
  } as unknown as AwsProvider;

  const serverless: ServerlessInstance = {
    service: {
      service: 'svc',
      provider: {
        name: 'aws',
        compiledCloudFormationTemplate: template,
      },
      functions,
      getAllFunctions: () => Object.keys(functions),
      getFunction: (name: string) =>
        ({ ...functions[name], name }) as ServerlessFunctionConfig & {
          name: string;
        },
    },
    providers: { aws: provider },
    cli: { log: () => undefined },
  } as unknown as ServerlessInstance;

  return { serverless, provider, template };
}

describe('role-builder — Bug 1 (lookupByLogicalId prefix collision)', () => {
  it('assigns the right role to each EventSourceMapping when two function names share a prefix', () => {
    const fn: ServerlessFunctionConfig = {
      handler: 'h.fn',
      iamRoleStatements: [
        { Effect: 'Allow', Action: ['s3:GetObject'], Resource: '*' },
      ],
      events: [{ sqs: { arn: 'arn:aws:sqs:us-east-1:111:fn-q' } }],
    };
    const fnExtra: ServerlessFunctionConfig = {
      handler: 'h.fnExtra',
      iamRoleStatements: [
        { Effect: 'Allow', Action: ['s3:PutObject'], Resource: '*' },
      ],
      events: [{ sqs: { arn: 'arn:aws:sqs:us-east-1:111:fnExtra-q' } }],
    };
    const { serverless, provider, template } = makeServerless({
      functions: { fn, fnExtra },
      extraResources: {
        FnEventSourceMapping: {
          Type: 'AWS::Lambda::EventSourceMapping',
          Properties: {
            FunctionName: { 'Fn::GetAtt': ['FnLambdaFunction', 'Arn'] },
            EventSourceArn: 'arn:aws:sqs:us-east-1:111:fn-q',
          },
        },
        FnExtraEventSourceMapping: {
          Type: 'AWS::Lambda::EventSourceMapping',
          Properties: {
            FunctionName: { 'Fn::GetAtt': ['FnExtraLambdaFunction', 'Arn'] },
            EventSourceArn: 'arn:aws:sqs:us-east-1:111:fnExtra-q',
          },
        },
      },
    });

    applyPerFunctionRoles({ serverless, provider, settings: DEFAULT_SETTINGS });

    expect(template.Resources.FnEventSourceMapping?.DependsOn).toBe(
      'FnIamRoleLambdaExecution',
    );
    expect(template.Resources.FnExtraEventSourceMapping?.DependsOn).toBe(
      'FnExtraIamRoleLambdaExecution',
    );
  });

  it('handles the reverse insertion order (longer-name function declared first)', () => {
    // Same scenario, opposite Map insertion order. The pre-fix heuristic
    // was order-dependent; the fix should be order-independent.
    const fnExtra: ServerlessFunctionConfig = {
      handler: 'h.fnExtra',
      iamRoleStatements: [
        { Effect: 'Allow', Action: ['s3:PutObject'], Resource: '*' },
      ],
      events: [{ sqs: { arn: 'arn:aws:sqs:us-east-1:111:fnExtra-q' } }],
    };
    const fn: ServerlessFunctionConfig = {
      handler: 'h.fn',
      iamRoleStatements: [
        { Effect: 'Allow', Action: ['s3:GetObject'], Resource: '*' },
      ],
      events: [{ sqs: { arn: 'arn:aws:sqs:us-east-1:111:fn-q' } }],
    };
    const { serverless, provider, template } = makeServerless({
      functions: { fnExtra, fn },
      extraResources: {
        FnEsm: {
          Type: 'AWS::Lambda::EventSourceMapping',
          Properties: {
            FunctionName: { 'Fn::GetAtt': ['FnLambdaFunction', 'Arn'] },
            EventSourceArn: 'arn:aws:sqs:us-east-1:111:fn-q',
          },
        },
        FnExtraEsm: {
          Type: 'AWS::Lambda::EventSourceMapping',
          Properties: {
            FunctionName: { 'Fn::GetAtt': ['FnExtraLambdaFunction', 'Arn'] },
            EventSourceArn: 'arn:aws:sqs:us-east-1:111:fnExtra-q',
          },
        },
      },
    });

    applyPerFunctionRoles({ serverless, provider, settings: DEFAULT_SETTINGS });

    expect(template.Resources.FnEsm?.DependsOn).toBe(
      'FnIamRoleLambdaExecution',
    );
    expect(template.Resources.FnExtraEsm?.DependsOn).toBe(
      'FnExtraIamRoleLambdaExecution',
    );
  });
});

describe('role-builder — Bug 2 (Policies array leak)', () => {
  it('does not propagate Policies[1..n] from the global role to per-function roles', () => {
    const fn: ServerlessFunctionConfig = {
      handler: 'h.fn',
      iamRoleStatements: [
        { Effect: 'Allow', Action: ['s3:GetObject'], Resource: '*' },
      ],
    };
    // Simulate a third-party plugin that appends a second inline policy to
    // the global role. This must NOT appear on per-function roles.
    const globalRole: CloudFormationResource = {
      Type: 'AWS::IAM::Role',
      Properties: {
        RoleName: 'svc-stage-region-lambdaRole',
        AssumeRolePolicyDocument: { Version: '2012-10-17', Statement: [] },
        Policies: [
          {
            PolicyName: 'svc-stage-lambda',
            PolicyDocument: { Version: '2012-10-17', Statement: [] },
          },
          {
            // A leaked extra inline policy.
            PolicyName: 'extraneous-vpc-flow-logs',
            PolicyDocument: {
              Version: '2012-10-17',
              Statement: [
                {
                  Effect: 'Allow',
                  Action: ['logs:CreateLogGroup'],
                  Resource: 'arn:aws:logs:*:*:log-group:/vpc/flow/*',
                },
              ],
            },
          },
        ],
        ManagedPolicyArns: [],
      } as IamRoleProperties,
    };
    const { serverless, provider, template } = makeServerless({
      functions: { fn },
      globalRole,
    });

    applyPerFunctionRoles({ serverless, provider, settings: DEFAULT_SETTINGS });

    const perFunctionRole = template.Resources.FnIamRoleLambdaExecution as
      { Properties: IamRoleProperties } | undefined;
    expect(perFunctionRole).toBeDefined();
    const policies = perFunctionRole?.Properties.Policies;
    expect(policies).toBeDefined();
    expect(policies).toHaveLength(1);
    const firstPolicy = policies?.[0] as { PolicyName?: string } | undefined;
    expect(firstPolicy?.PolicyName).toBe('iam-roles-per-function-inline');
  });
});

describe('a function with only iamRoleStatementsTemplate', () => {
  const read = [
    { Effect: 'Allow' as const, Action: ['dynamodb:GetItem'], Resource: '*' },
  ];

  function setup(
    functions: Record<string, ServerlessFunctionConfig>,
    config: Record<string, unknown> = {},
    options: Record<string, unknown> = {},
  ) {
    const { serverless, template } = makeServerless({ functions });
    serverless.service.custom = {
      interlaceIamRolesPerFunction: {
        statementTemplates: { read },
        ...config,
      },
    };
    const log: string[] = [];
    serverless.cli.log = (message: string) => {
      log.push(message);
    };
    const { hooks } = new InterlaceIamRolesPlugin(serverless, options);
    const run = (hook: string) => (hooks[hook] as () => void)();
    return { run, template, log: () => log.join('\n') };
  }

  const templateOnly = { handler: 'h.f', iamRoleStatementsTemplate: 'read' };

  it('gets its own role with the template statements', () => {
    const { run, template } = setup({ f: templateOnly });
    run('before:package:finalize');

    const role = template.Resources.FIamRoleLambdaExecution
      ?.Properties as IamRoleProperties;
    expect(role.Policies?.[0]?.PolicyDocument.Statement).toContainEqual(
      read[0],
    );
    expect(template.Resources.FLambdaFunction?.Properties?.Role).toEqual({
      'Fn::GetAtt': ['FIamRoleLambdaExecution', 'Arn'],
    });
  });

  it('fails packaging when the template name is unknown', () => {
    const { run } = setup({
      f: { handler: 'h.f', iamRoleStatementsTemplate: 'raed' },
    });
    expect(() => run('before:package:finalize')).toThrow(
      'unknown statement template "raed"',
    );
  });

  it('fails packaging when the function also sets role', () => {
    const { run } = setup({
      f: { ...templateOnly, role: 'arn:aws:iam::111111111111:role/r' },
    });
    expect(() => run('before:package:finalize')).toThrow(
      "both 'role' and 'iamRoleStatementsTemplate'",
    );
  });

  it('satisfies requirePerFunctionRoles and lets suppressGlobalRole drop the global role', () => {
    const { run, template } = setup(
      { f: templateOnly },
      { requirePerFunctionRoles: true, suppressGlobalRole: true },
    );
    run('before:package:finalize');
    expect(template.Resources).toHaveProperty('FIamRoleLambdaExecution');
    expect(template.Resources).not.toHaveProperty('IamRoleLambdaExecution');
  });

  it('counts as having its own role in iam audit and iam status', () => {
    const { run, log } = setup({ f: templateOnly }, {}, { strict: true });
    run('iam:audit:audit');
    run('iam:status:status');
    expect(log()).toMatch(/With per-function roles:\s+1$/m);
    expect(log()).toMatch(/With per-function role:\s+1$/m);
  });

  it('leaves a function with neither key on the global role', () => {
    const plain = { handler: 'h.g' };
    const { run, template, log } = setup(
      { f: templateOnly, g: plain },
      { suppressGlobalRole: true },
      { strict: true },
    );
    run('before:package:finalize');
    expect(template.Resources).not.toHaveProperty('GIamRoleLambdaExecution');
    expect(template.Resources).toHaveProperty('IamRoleLambdaExecution');
    expect(() => run('iam:audit:audit')).toThrow('1 function(s)');
    run('iam:status:status');
    expect(log()).toMatch(/Falling back to global role:\s+1$/m);

    const required = setup({ g: plain }, { requirePerFunctionRoles: true });
    expect(() => required.run('before:package:finalize')).toThrow(
      'requirePerFunctionRoles is enabled',
    );
  });
});
