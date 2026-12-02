import type {
	WebitelImApiGatewayV1GivePreviewResponse as ThreadGivePreviewResponse,
	WebitelImApiGatewayV1ThreadPermissions as ThreadMemberPermissions,
	ThreadPermissionUpdateParams as ThreadMemberPermissionsUpdate,
	WebitelImApiGatewayV1ThreadPreview as ThreadPreviewModel,
	WebitelImApiGatewayV1ThreadPreviewServiceGivePreviewBody as ThreadPreviewServiceGivePreviewBody,
	WebitelImApiGatewayV1ThreadPreviewServiceRemoveFromPreviewBody as ThreadPreviewServiceRemoveFromPreviewBody,
	WebitelImApiGatewayV1ThreadPreviewServiceUpgradePreviewToFullMemberBody as ThreadPreviewServiceUpgradeBody,
	WebitelImApiGatewayV1UpgradePreviewToFullMemberResponse as ThreadUpgradePreviewRawResponse,
} from '@webitel/api-services/gen/models';

/** `contact` gets read access for `durationMs` (int64 string, from now). */
type ThreadGivePreviewParams = Required<
	Pick<ThreadPreviewServiceGivePreviewBody, 'contact'>
> &
	ThreadPreviewServiceGivePreviewBody;

type ThreadRemoveFromPreviewParams = Required<
	Pick<ThreadPreviewServiceRemoveFromPreviewBody, 'contact'>
>;

type ThreadUpgradePreviewParams = Required<
	Pick<ThreadPreviewServiceUpgradeBody, 'contact'>
> &
	ThreadPreviewServiceUpgradeBody;

export type {
	ThreadGivePreviewParams,
	ThreadGivePreviewResponse,
	ThreadMemberPermissions,
	ThreadMemberPermissionsUpdate,
	ThreadPreviewModel,
	ThreadRemoveFromPreviewParams,
	ThreadUpgradePreviewParams,
	ThreadUpgradePreviewRawResponse,
};
